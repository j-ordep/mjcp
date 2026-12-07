-- Append new days to a published plan in one transaction. The single-day
-- implementation remains responsible for eligibility, conflicts and notifications.
create function schedule_private.add_occurrences(p_plan_id uuid, p_occurrences jsonb, p_expected_revision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.schedule_plans; o jsonb; detail jsonb; revision text := p_expected_revision;
begin
  perform pg_advisory_xact_lock(650216042);
  perform schedule_private.actor();
  select * into p from public.schedule_plans where id = p_plan_id;
  if not found or p.status <> 'published' or not schedule_private.can_manage(p.ministry_id) then
    raise exception 'Sem permissão para adicionar uma ocorrência.' using errcode = '42501'; end if;
  perform schedule_private.assert_revision(p.id, p_expected_revision);
  if p_occurrences is null or jsonb_typeof(p_occurrences) <> 'array' then
    raise exception 'Ocorrências inválidas.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_occurrences) not between 1 and 31 then
    raise exception 'Inclua entre 1 e 31 ocorrências.' using errcode = 'P0001'; end if;

  for o in select value from jsonb_array_elements(p_occurrences) loop
    if jsonb_typeof(o) <> 'object' then raise exception 'Ocorrência inválida.' using errcode = 'P0001'; end if;
    if jsonb_typeof(o->'date') is distinct from 'string' or o->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(jsonb_typeof(o->'time'), 'null') not in ('string','null')
      or coalesce(jsonb_typeof(o->'title'), 'null') not in ('string','null')
      or coalesce(jsonb_typeof(o->'notes'), 'null') not in ('string','null') then
      raise exception 'Data ou informações da ocorrência inválidas.' using errcode = 'P0001'; end if;
    -- Do not catch errors: a failure must undo every earlier day and notification.
    detail := schedule_private.add_occurrence(p.id, (o->>'date')::date, o->>'time', o->>'title',
      o->>'notes', o->'assignments', revision);
    revision := detail->>'revision';
  end loop;
  return detail;
end $$;

create function public.monthly_schedule_add_occurrences(p_plan_id uuid, p_occurrences jsonb, p_expected_revision text) returns jsonb
language sql security invoker set search_path = '' as $$
  select schedule_private.add_occurrences(p_plan_id, p_occurrences, p_expected_revision);
$$;

-- A private draft occupies the ministry/month but its contents remain author-only.
-- Report that condition before preparing another draft, without exposing the row.
create function schedule_private.plan_context(p_ministry_id uuid, p_reference_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.schedule_plans;
begin
  perform schedule_private.actor();
  if not schedule_private.can_manage(p_ministry_id) then
    raise exception 'Sem permissão para gerenciar este ministério.' using errcode = '42501'; end if;
  if p_reference_month is null or not isfinite(p_reference_month) or extract(day from p_reference_month) <> 1 then
    raise exception 'Mês inválido.' using errcode = 'P0001'; end if;
  select * into p from public.schedule_plans
    where ministry_id = p_ministry_id and reference_month = p_reference_month;
  if not found then return jsonb_build_object('plan',null::jsonb); end if;
  if not schedule_private.can_read(p.id) then
    raise exception 'Já existe um rascunho privado deste ministério neste mês. O autor precisa concluir ou publicar o planejamento.'
      using errcode = 'P0001'; end if;
  return jsonb_build_object('plan',schedule_private.detail(p.id));
end $$;

create function public.monthly_schedule_context(p_ministry_id uuid, p_reference_month date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select schedule_private.plan_context(p_ministry_id, p_reference_month);
$$;

revoke all on function schedule_private.add_occurrences(uuid,jsonb,text),
  public.monthly_schedule_add_occurrences(uuid,jsonb,text), schedule_private.plan_context(uuid,date),
  public.monthly_schedule_context(uuid,date) from public, anon, authenticated;
grant execute on function schedule_private.add_occurrences(uuid,jsonb,text),
  public.monthly_schedule_add_occurrences(uuid,jsonb,text), schedule_private.plan_context(uuid,date),
  public.monthly_schedule_context(uuid,date) to authenticated;

notify pgrst, 'reload schema';
