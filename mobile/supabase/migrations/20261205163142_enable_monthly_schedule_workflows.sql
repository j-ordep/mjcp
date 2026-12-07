-- Manual monthly schedules. Existing rows and identifiers are retained.
-- Every application schedule write takes the same transaction lock. This deliberately
-- favors a simple, auditable conflict guarantee for a small church over parallel writes.
create schema if not exists schedule_private;
revoke all on schema schedule_private from public, anon, authenticated;
grant usage on schema schedule_private to authenticated;

create index if not exists occurrences_plan_date_idx on public.schedule_occurrences(plan_id, date);
create index if not exists assignments_occurrence_idx on public.schedule_occurrence_assignments(occurrence_id);
create index if not exists swaps_occurrence_idx on public.swap_requests(occurrence_id);

create function schedule_private.actor() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.users where id = auth.uid()) then
    raise exception 'Autenticação necessária.' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create function schedule_private.can_manage(p_ministry_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    exists(select 1 from public.users where id = auth.uid() and access_role = 'admin')
    or exists(select 1 from public.ministry_members where ministry_id = p_ministry_id
      and user_id = auth.uid() and is_leader)
  );
$$;

create function schedule_private.can_read(p_plan_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists(select 1 from public.schedule_plans p
    where p.id = p_plan_id and (
      (p.status = 'draft' and p.created_by_user_id = auth.uid())
      or (p.status = 'published' and (schedule_private.can_manage(p.ministry_id)
        or exists(select 1 from public.ministry_members m where m.ministry_id = p.ministry_id and m.user_id = auth.uid())))
    ));
$$;

create function schedule_private.eligible(p_ministry_id uuid, p_position_id uuid, p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.ministry_members m
    join public.ministry_member_capabilities c on c.member_id = m.id and c.ministry_id = m.ministry_id
    join public.ministry_positions p on p.id = c.position_id and p.ministry_id = m.ministry_id
    where m.ministry_id = p_ministry_id and m.user_id = p_user_id and p.id = p_position_id);
$$;

create function schedule_private.conflict(p_user_id uuid, p_date date, p_exclude_occurrence uuid default null) returns text
language sql stable security definer set search_path = '' as $$
  select 'Conflito: ' || coalesce(u.full_name, 'Integrante') || ' — ' || m.name || ' — ' || o.date::text
  from public.schedule_occurrence_assignments a
  join public.schedule_occurrences o on o.id = a.occurrence_id
  join public.schedule_plans p on p.id = o.plan_id
  join public.ministries m on m.id = o.ministry_id
  join public.users u on u.id = a.user_id
  where a.user_id = p_user_id and o.date = p_date and p.status = 'published'
    and a.status in ('pending', 'confirmed') and (p_exclude_occurrence is null or o.id <> p_exclude_occurrence)
  order by o.id limit 1;
$$;

create function schedule_private.notify(p_user_id uuid, p_title text, p_type text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications(user_id, title, type, data) values(p_user_id, p_title, p_type, p_data);
$$;

-- An opaque change token, never an authorization credential. Full persisted
-- rows and deterministic ordering include confirmations and resolved swaps.
-- UTC keeps timestamptz JSON stable if two callers use different session zones.
create function schedule_private.revision(p_plan_id uuid) returns text
language sql stable security definer set search_path = '' set timezone = 'UTC' as $$
  select md5(jsonb_build_object('plan', to_jsonb(p),
    'occurrences', coalesce((select jsonb_agg(to_jsonb(o) || jsonb_build_object(
      'assignments', coalesce((select jsonb_agg(to_jsonb(a) order by a.id)
        from public.schedule_occurrence_assignments a where a.occurrence_id = o.id), '[]'::jsonb),
      'swaps', coalesce((select jsonb_agg(to_jsonb(s) order by s.id)
        from public.swap_requests s where s.occurrence_id = o.id), '[]'::jsonb)) order by o.id)
      from public.schedule_occurrences o where o.plan_id = p.id), '[]'::jsonb))::text)
  from public.schedule_plans p where p.id = p_plan_id;
$$;

create function schedule_private.assert_revision(p_plan_id uuid, p_expected_revision text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_expected_revision is null or p_expected_revision is distinct from schedule_private.revision(p_plan_id) then
    raise exception 'A escala mudou. Recarregue antes de salvar.' using errcode = 'P0001';
  end if;
end $$;

create function schedule_private.summary(p public.schedule_plans) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'ministry_id', p.ministry_id,
    'ministry_name', m.name, 'reference_month', p.reference_month, 'status', p.status,
    'created_by_user_id', p.created_by_user_id, 'published_at', p.published_at,
    'can_manage', schedule_private.can_manage(p.ministry_id) and (p.status = 'published' or p.created_by_user_id = auth.uid()))
  from public.ministries m where m.id = p.ministry_id;
$$;

create function schedule_private.list_plans() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform schedule_private.actor();
  return coalesce((select jsonb_agg(schedule_private.summary(p) order by p.reference_month desc, p.created_at desc)
    from public.schedule_plans p where schedule_private.can_read(p.id)), '[]'::jsonb);
end $$;

create function schedule_private.detail(p_plan_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.schedule_plans;
begin
  perform schedule_private.actor();
  if not schedule_private.can_read(p_plan_id) then raise exception 'Escala não disponível.' using errcode = '42501'; end if;
  select * into strict p from public.schedule_plans where id = p_plan_id;
  return schedule_private.summary(p) || jsonb_build_object(
    'revision', schedule_private.revision(p.id),
    'occurrences', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'date', o.date,
      'time', to_char(o.time, 'HH24:MI'), 'title', o.title, 'notes', o.notes,
      'assignments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id,
        'user_id', a.user_id, 'position_id', a.position_id, 'full_name', u.full_name,
        'position_name', pos.name, 'status', a.status, 'pending_swap_id', s.id,
        'requester_user_id', s.requester_user_id) order by u.full_name, a.id)
        from public.schedule_occurrence_assignments a join public.users u on u.id = a.user_id
        join public.ministry_positions pos on pos.id = a.position_id
        left join public.swap_requests s on s.assignment_id = a.id and s.status = 'pending'
        where a.occurrence_id = o.id), '[]'::jsonb)) order by o.date, o.id)
      from public.schedule_occurrences o where o.plan_id = p.id), '[]'::jsonb),
    'members', case when schedule_private.can_manage(p.ministry_id) then coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'full_name', u.full_name,
        'position_ids', coalesce((select jsonb_agg(c.position_id order by c.position_id)
          from public.ministry_member_capabilities c where c.member_id = m.id), '[]'::jsonb)) order by u.full_name, m.id)
      from public.ministry_members m join public.users u on u.id = m.user_id where m.ministry_id = p.ministry_id), '[]'::jsonb) else '[]'::jsonb end,
    'positions', coalesce((select jsonb_agg(jsonb_build_object('id', pos.id, 'name', pos.name) order by pos.name)
      from public.ministry_positions pos where pos.ministry_id = p.ministry_id), '[]'::jsonb),
    'warnings', case when schedule_private.can_manage(p.ministry_id) then coalesce((
      select jsonb_agg(w.warning) from (
        select jsonb_build_object('kind', 'blocked', 'user_id', b.user_id, 'date', b.date,
          'message', coalesce(u.full_name, 'Integrante') || ': indisponibilidade informada' || case when b.reason is null then '' else ' — ' || b.reason end) warning
        from public.blocked_dates b join public.ministry_members m on m.user_id = b.user_id and m.ministry_id = p.ministry_id
        join public.users u on u.id = b.user_id
        where b.date >= p.reference_month and b.date < p.reference_month + interval '1 month'
        union all
        select jsonb_build_object('kind', 'conflict', 'user_id', a.user_id, 'date', o.date,
          'message', 'Conflito: ' || coalesce(u.full_name, 'Integrante') || ' — ' || other_ministry.name || ' — ' || o.date::text)
        from public.schedule_occurrence_assignments a join public.schedule_occurrences o on o.id = a.occurrence_id
        join public.schedule_plans other_plan on other_plan.id = o.plan_id
        join public.users u on u.id = a.user_id join public.ministries other_ministry on other_ministry.id = o.ministry_id
        where other_plan.status = 'published' and a.status in ('pending', 'confirmed')
          and o.date >= p.reference_month and o.date < p.reference_month + interval '1 month' and o.plan_id <> p.id
          and exists(select 1 from public.ministry_members m where m.ministry_id = p.ministry_id and m.user_id = a.user_id)
      ) w), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- Validate before any mutation. Malformed UUIDs/dates are also rejected by PostgreSQL.
create function schedule_private.validate_occurrence(p_ministry uuid, p_month date, p_date date,
  p_time text, p_title text, p_notes text, p_assignments jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare a jsonb;
begin
  if p_date is null or not isfinite(p_date) or p_date < p_month or p_date >= p_month + interval '1 month' then
    raise exception 'A data deve pertencer ao mês do planejamento.' using errcode = 'P0001'; end if;
  if p_time is not null and p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Horário inválido; use HH:mm.' using errcode = 'P0001'; end if;
  if length(p_title) > 120 or length(p_notes) > 2000 then raise exception 'Título ou observações excedem o limite.' using errcode = 'P0001'; end if;
  if p_assignments is null or jsonb_typeof(p_assignments) <> 'array' then raise exception 'Equipe inválida.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_assignments) > 100 then raise exception 'Equipe excede 100 integrantes.' using errcode = 'P0001'; end if;
  for a in select value from jsonb_array_elements(p_assignments) loop
    if jsonb_typeof(a) <> 'object' or not schedule_private.eligible(p_ministry, (a->>'position_id')::uuid, (a->>'user_id')::uuid) then
      raise exception 'Integrante ou função não habilitados neste ministério.' using errcode = 'P0001'; end if;
  end loop;
  if exists(select 1 from jsonb_array_elements(p_assignments) x group by x->>'user_id' having count(*) > 1) then
    raise exception 'A pessoa só pode participar uma vez por ocorrência.' using errcode = 'P0001'; end if;
end $$;

create function schedule_private.save_draft(p_plan_id uuid, p_ministry_id uuid, p_reference_month date, p_occurrences jsonb, p_expected_revision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid; p public.schedule_plans; o jsonb; a jsonb; v_occurrence_id uuid; keep_dates date[] := '{}';
begin
  perform pg_advisory_xact_lock(650216042);
  actor := schedule_private.actor();
  if not schedule_private.can_manage(p_ministry_id) then raise exception 'Sem permissão para gerenciar este ministério.' using errcode = '42501'; end if;
  if p_reference_month is null or not isfinite(p_reference_month) or extract(day from p_reference_month) <> 1 then
    raise exception 'Mês inválido.' using errcode = 'P0001'; end if;
  if p_occurrences is null or jsonb_typeof(p_occurrences) <> 'array' then raise exception 'Ocorrências inválidas.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_occurrences) > 31 then raise exception 'Máximo de 31 ocorrências.' using errcode = 'P0001'; end if;
  if p_plan_id is not null then
    select * into p from public.schedule_plans where id = p_plan_id;
    if not found or p.created_by_user_id <> actor or p.status <> 'draft' or p.ministry_id <> p_ministry_id or p.reference_month <> p_reference_month then
      raise exception 'Rascunho não disponível para edição.' using errcode = '42501'; end if;
    perform schedule_private.assert_revision(p.id, p_expected_revision);
  end if;
  for o in select value from jsonb_array_elements(p_occurrences) loop
    if jsonb_typeof(o) <> 'object' then raise exception 'Ocorrência inválida.' using errcode = 'P0001'; end if;
    if jsonb_typeof(o->'date') is distinct from 'string' or o->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or jsonb_typeof(o->'time') not in ('string','null') or jsonb_typeof(o->'title') not in ('string','null')
      or jsonb_typeof(o->'notes') not in ('string','null') then
      raise exception 'Data ou informações da ocorrência inválidas.' using errcode = 'P0001'; end if;
    perform schedule_private.validate_occurrence(p_ministry_id, p_reference_month, (o->>'date')::date, o->>'time', o->>'title', o->>'notes', o->'assignments');
    if (o->>'date')::date < (clock_timestamp() at time zone 'America/Sao_Paulo')::date then raise exception 'Não é possível preparar uma ocorrência passada.' using errcode = 'P0001'; end if;
    if (o->>'date')::date = any(keep_dates) then raise exception 'Data repetida.' using errcode = 'P0001'; end if;
    keep_dates := array_append(keep_dates, (o->>'date')::date);
  end loop;
  if p_plan_id is null then
    if exists(select 1 from public.schedule_plans where ministry_id = p_ministry_id and reference_month = p_reference_month) then
      raise exception 'Já existe um planejamento deste ministério neste mês.' using errcode = 'P0001'; end if;
    insert into public.schedule_plans(ministry_id, reference_month, created_by_user_id)
    values(p_ministry_id, p_reference_month, actor) returning * into p;
  end if;
  delete from public.schedule_occurrence_assignments where occurrence_id in (
    select id from public.schedule_occurrences where plan_id = p.id and not(date = any(keep_dates)));
  delete from public.schedule_occurrences where plan_id = p.id and not(date = any(keep_dates));
  for o in select value from jsonb_array_elements(p_occurrences) loop
    insert into public.schedule_occurrences(plan_id, ministry_id, date, time, title, notes)
    values(p.id, p_ministry_id, (o->>'date')::date, (o->>'time')::time, nullif(btrim(o->>'title'), ''), nullif(btrim(o->>'notes'), ''))
    on conflict(ministry_id, date) do update set time = excluded.time, title = excluded.title, notes = excluded.notes
    where public.schedule_occurrences.plan_id = p.id returning id into v_occurrence_id;
    if v_occurrence_id is null then raise exception 'Já existe uma ocorrência deste ministério nesta data.' using errcode = 'P0001'; end if;
    delete from public.schedule_occurrence_assignments x where x.occurrence_id = v_occurrence_id and not exists(
      select 1 from jsonb_array_elements(o->'assignments') y where (y->>'user_id')::uuid = x.user_id);
    for a in select value from jsonb_array_elements(o->'assignments') loop
      insert into public.schedule_occurrence_assignments(occurrence_id, ministry_id, user_id, position_id)
      values(v_occurrence_id, p_ministry_id, (a->>'user_id')::uuid, (a->>'position_id')::uuid)
      on conflict on constraint assignments_occurrence_user_unique do update set position_id = excluded.position_id;
    end loop;
  end loop;
  return schedule_private.detail(p.id);
end $$;

create function schedule_private.publish(p_plan_id uuid, p_expected_revision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.schedule_plans; o public.schedule_occurrences; a public.schedule_occurrence_assignments; conflict_message text;
begin
  perform pg_advisory_xact_lock(650216042);
  perform schedule_private.actor();
  select * into p from public.schedule_plans where id = p_plan_id;
  if not found or not schedule_private.can_manage(p.ministry_id) or (p.status = 'draft' and p.created_by_user_id <> auth.uid()) then
    raise exception 'Escala não disponível para publicação.' using errcode = '42501'; end if;
  if p.status = 'published' then return schedule_private.detail(p.id); end if;
  perform schedule_private.assert_revision(p.id, p_expected_revision);
  if not exists(select 1 from public.schedule_occurrences where plan_id = p.id) then raise exception 'Inclua pelo menos uma ocorrência.' using errcode = 'P0001'; end if;
  for o in select * from public.schedule_occurrences where plan_id = p.id loop
    if o.date < (clock_timestamp() at time zone 'America/Sao_Paulo')::date then raise exception 'Ocorrência passada: %', o.date using errcode = 'P0001'; end if;
    perform schedule_private.validate_occurrence(p.ministry_id, p.reference_month, o.date, to_char(o.time, 'HH24:MI'), o.title, o.notes,
      coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'position_id', x.position_id)) from public.schedule_occurrence_assignments x where x.occurrence_id = o.id and x.status in ('pending','confirmed')), '[]'::jsonb));
    for a in select * from public.schedule_occurrence_assignments where occurrence_id = o.id and status in ('pending','confirmed') loop
      conflict_message := schedule_private.conflict(a.user_id, o.date, o.id);
      if conflict_message is not null then raise exception '%', conflict_message using errcode = 'P0001'; end if;
    end loop;
  end loop;
  update public.schedule_plans set status = 'published', published_at = clock_timestamp() where id = p.id;
  for a in select x.* from public.schedule_occurrence_assignments x join public.schedule_occurrences y on y.id = x.occurrence_id where y.plan_id = p.id and x.status in ('pending','confirmed') loop
    perform schedule_private.notify(a.user_id, 'Nova escala publicada', 'schedule', jsonb_build_object('plan_id', p.id, 'occurrence_id', a.occurrence_id, 'assignment_id', a.id));
  end loop;
  return schedule_private.detail(p.id);
end $$;

create function schedule_private.save_occurrence(p_occurrence_id uuid, p_date date, p_time text, p_title text, p_notes text, p_assignments jsonb, p_expected_revision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.schedule_occurrences; p public.schedule_plans; a jsonb; old_a public.schedule_occurrence_assignments; conflict_message text; affected uuid[]; assignment_id uuid;
begin
  perform pg_advisory_xact_lock(650216042);
  perform schedule_private.actor();
  select * into o from public.schedule_occurrences where id = p_occurrence_id;
  if not found then raise exception 'Ocorrência não disponível.' using errcode = '42501'; end if;
  select * into strict p from public.schedule_plans where id = o.plan_id;
  if p.status <> 'published' or not schedule_private.can_manage(o.ministry_id) then raise exception 'Sem permissão para editar esta ocorrência.' using errcode = '42501'; end if;
  perform schedule_private.assert_revision(p.id, p_expected_revision);
  if least(o.date, p_date) < (clock_timestamp() at time zone 'America/Sao_Paulo')::date then raise exception 'O dia da ocorrência já terminou.' using errcode = 'P0001'; end if;
  perform schedule_private.validate_occurrence(o.ministry_id, p.reference_month, p_date, p_time, p_title, p_notes, p_assignments);
  if exists(select 1 from public.schedule_occurrences where ministry_id = o.ministry_id and date = p_date and id <> o.id) then
    raise exception 'Já existe uma ocorrência deste ministério nesta data.' using errcode = 'P0001'; end if;
  for a in select value from jsonb_array_elements(p_assignments) loop
    conflict_message := schedule_private.conflict((a->>'user_id')::uuid, p_date, o.id);
    if conflict_message is not null then raise exception '%', conflict_message using errcode = 'P0001'; end if;
  end loop;
  select coalesce(array_agg(user_id), '{}'::uuid[]) into affected from public.schedule_occurrence_assignments where occurrence_id = o.id and status in ('pending','confirmed');
  -- A reschedule, removal or role correction invalidates the outstanding request.
  update public.swap_requests s set status = 'cancelled', resolved_at = clock_timestamp()
  from public.schedule_occurrence_assignments x where s.assignment_id = x.id and x.occurrence_id = o.id and s.status = 'pending'
    and (o.date <> p_date or not exists(select 1 from jsonb_array_elements(p_assignments) j where (j->>'user_id')::uuid = x.user_id and (j->>'position_id')::uuid = x.position_id));
  update public.schedule_occurrences set date = p_date, time = p_time::time, title = nullif(btrim(p_title), ''), notes = nullif(btrim(p_notes), '') where id = o.id;
  update public.schedule_occurrence_assignments x set status = 'declined', confirmed_at = null
    where x.occurrence_id = o.id and x.status in ('pending','confirmed') and not exists(select 1 from jsonb_array_elements(p_assignments) j where (j->>'user_id')::uuid = x.user_id);
  for a in select value from jsonb_array_elements(p_assignments) loop
    insert into public.schedule_occurrence_assignments as target(occurrence_id, ministry_id, user_id, position_id)
    values(o.id, o.ministry_id, (a->>'user_id')::uuid, (a->>'position_id')::uuid)
    on conflict on constraint assignments_occurrence_user_unique do update set position_id = excluded.position_id,
      status = case when target.position_id = excluded.position_id and target.status in ('pending','confirmed') and o.date = p_date then target.status else 'pending' end,
      confirmed_at = case when target.position_id = excluded.position_id and target.status in ('pending','confirmed') and o.date = p_date then target.confirmed_at else null end
    returning id into assignment_id;
    affected := array_append(affected, (a->>'user_id')::uuid);
  end loop;
  for old_a in select distinct on (x.user_id) x.* from public.schedule_occurrence_assignments x where x.occurrence_id = o.id and x.user_id = any(affected) loop
    perform schedule_private.notify(old_a.user_id, 'Escala atualizada', 'schedule', jsonb_build_object('plan_id', p.id, 'occurrence_id', o.id, 'assignment_id', old_a.id));
  end loop;
  return schedule_private.detail(p.id);
end $$;

create function schedule_private.add_occurrence(p_plan_id uuid, p_date date, p_time text, p_title text, p_notes text, p_assignments jsonb, p_expected_revision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.schedule_plans; a jsonb; v_occurrence_id uuid; v_assignment_id uuid; conflict_message text;
begin
  perform pg_advisory_xact_lock(650216042);
  perform schedule_private.actor();
  select * into p from public.schedule_plans where id = p_plan_id;
  if not found or p.status <> 'published' or not schedule_private.can_manage(p.ministry_id) then
    raise exception 'Sem permissão para adicionar uma ocorrência.' using errcode = '42501'; end if;
  perform schedule_private.assert_revision(p.id, p_expected_revision);
  perform schedule_private.validate_occurrence(p.ministry_id, p.reference_month, p_date, p_time, p_title, p_notes, p_assignments);
  if exists(select 1 from public.schedule_occurrences where ministry_id = p.ministry_id and date = p_date) then
    raise exception 'Já existe uma ocorrência deste ministério nesta data.' using errcode = 'P0001'; end if;
  if p_date < (clock_timestamp() at time zone 'America/Sao_Paulo')::date then raise exception 'O dia da ocorrência já terminou.' using errcode = 'P0001'; end if;
  for a in select value from jsonb_array_elements(p_assignments) loop
    conflict_message := schedule_private.conflict((a->>'user_id')::uuid, p_date);
    if conflict_message is not null then raise exception '%', conflict_message using errcode = 'P0001'; end if;
  end loop;
  insert into public.schedule_occurrences(plan_id, ministry_id, date, time, title, notes)
    values(p.id, p.ministry_id, p_date, p_time::time, nullif(btrim(p_title), ''), nullif(btrim(p_notes), '')) returning id into v_occurrence_id;
  for a in select value from jsonb_array_elements(p_assignments) loop
    insert into public.schedule_occurrence_assignments(occurrence_id, ministry_id, user_id, position_id)
      values(v_occurrence_id, p.ministry_id, (a->>'user_id')::uuid, (a->>'position_id')::uuid) returning id into v_assignment_id;
    perform schedule_private.notify((a->>'user_id')::uuid, 'Nova ocorrência de escala', 'schedule',
      jsonb_build_object('plan_id', p.id, 'occurrence_id', v_occurrence_id, 'assignment_id', v_assignment_id));
  end loop;
  return schedule_private.detail(p.id);
end $$;

create function schedule_private.participate(p_assignment_id uuid, p_action text, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.schedule_occurrence_assignments; o public.schedule_occurrences; p public.schedule_plans; s public.swap_requests; recipient uuid; payload jsonb;
begin
  perform pg_advisory_xact_lock(650216042);
  perform schedule_private.actor();
  select * into a from public.schedule_occurrence_assignments where id = p_assignment_id;
  if not found or a.user_id <> auth.uid() or a.status not in ('pending','confirmed') then raise exception 'Atribuição não disponível.' using errcode = '42501'; end if;
  select * into strict o from public.schedule_occurrences where id = a.occurrence_id;
  select * into strict p from public.schedule_plans where id = o.plan_id;
  if p.status <> 'published' or not exists(select 1 from public.ministry_members where user_id = auth.uid() and ministry_id = o.ministry_id) then raise exception 'Atribuição não disponível.' using errcode = '42501'; end if;
  if o.date < (clock_timestamp() at time zone 'America/Sao_Paulo')::date then raise exception 'O dia da ocorrência já terminou.' using errcode = 'P0001'; end if;
  if length(p_reason) > 500 then raise exception 'Motivo excede 500 caracteres.' using errcode = 'P0001'; end if;
  select * into s from public.swap_requests where assignment_id = a.id and status = 'pending';
  if p_action = 'confirm' then
    if s.id is not null then raise exception 'Cancele o pedido de troca antes de confirmar.' using errcode = 'P0001'; end if;
    update public.schedule_occurrence_assignments set status = 'confirmed', confirmed_at = clock_timestamp() where id = a.id;
  elsif p_action = 'request_swap' then
    if s.id is not null then return jsonb_build_object('ok', true); end if;
    insert into public.swap_requests(assignment_id, occurrence_id, requester_user_id, reason)
      values(a.id, o.id, auth.uid(), nullif(btrim(p_reason), '')) returning * into s;
    update public.schedule_occurrence_assignments set status = 'pending', confirmed_at = null where id = a.id;
    payload := jsonb_build_object('plan_id', p.id, 'occurrence_id', o.id, 'assignment_id', a.id, 'swap_request_id', s.id);
    for recipient in select distinct m.user_id from public.ministry_members m where m.ministry_id = o.ministry_id and m.user_id <> auth.uid()
      and (m.is_leader or schedule_private.eligible(o.ministry_id, a.position_id, m.user_id)) loop
      perform schedule_private.notify(recipient, 'Pedido de troca de escala', 'swap_request', payload);
    end loop;
  elsif p_action = 'cancel_swap' then
    if s.id is null or s.requester_user_id <> auth.uid() then raise exception 'Pedido pendente não disponível.' using errcode = 'P0001'; end if;
    update public.swap_requests set status = 'cancelled', resolved_at = clock_timestamp() where id = s.id;
    for recipient in select distinct user_id from public.notifications where data->>'swap_request_id' = s.id::text loop
      perform schedule_private.notify(recipient, 'Pedido de troca cancelado', 'swap_request', jsonb_build_object('plan_id', p.id, 'occurrence_id', o.id, 'assignment_id', a.id, 'swap_request_id', s.id));
    end loop;
  else raise exception 'Ação inválida.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;

create function schedule_private.accept_swap(p_swap_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.swap_requests; a public.schedule_occurrence_assignments; o public.schedule_occurrences; p public.schedule_plans; conflict_message text; recipient uuid;
begin
  perform pg_advisory_xact_lock(650216042);
  perform schedule_private.actor();
  select * into s from public.swap_requests where id = p_swap_id;
  if not found or s.status <> 'pending' then raise exception 'Este pedido já foi resolvido.' using errcode = 'P0001'; end if;
  select * into strict a from public.schedule_occurrence_assignments where id = s.assignment_id;
  select * into strict o from public.schedule_occurrences where id = s.occurrence_id;
  select * into strict p from public.schedule_plans where id = o.plan_id;
  if p.status <> 'published' or a.status not in ('pending','confirmed') or a.user_id <> s.requester_user_id
    or auth.uid() = s.requester_user_id or not schedule_private.eligible(o.ministry_id, a.position_id, auth.uid()) then
    raise exception 'Você não pode assumir esta troca.' using errcode = '42501'; end if;
  if o.date < (clock_timestamp() at time zone 'America/Sao_Paulo')::date then raise exception 'O dia da ocorrência já terminou.' using errcode = 'P0001'; end if;
  if exists(select 1 from public.schedule_occurrence_assignments where occurrence_id = o.id and user_id = auth.uid() and status in ('pending','confirmed')) then raise exception 'Você já participa desta ocorrência.' using errcode = 'P0001'; end if;
  conflict_message := schedule_private.conflict(auth.uid(), o.date, o.id);
  if conflict_message is not null then raise exception '%', conflict_message using errcode = 'P0001'; end if;
  -- Keep the assignment and all swap history; a previously removed row for the
  -- accepting user cannot be overwritten because it may also be referenced by history.
  if exists(select 1 from public.schedule_occurrence_assignments where occurrence_id = o.id and user_id = auth.uid()) then
    -- Reactivate that stable assignment and retire the requesting assignment.
    update public.schedule_occurrence_assignments set status = 'pending', confirmed_at = null, position_id = a.position_id where occurrence_id = o.id and user_id = auth.uid();
    update public.schedule_occurrence_assignments set status = 'swapped', confirmed_at = null where id = a.id;
  else
    update public.schedule_occurrence_assignments set user_id = auth.uid(), status = 'pending', confirmed_at = null where id = a.id;
  end if;
  update public.swap_requests set status = 'approved', accepted_by_user_id = auth.uid(), resolved_at = clock_timestamp() where id = s.id;
  for recipient in select s.requester_user_id union select auth.uid() union select user_id from public.ministry_members where ministry_id = o.ministry_id and is_leader loop
    perform schedule_private.notify(recipient, 'Troca de escala assumida', 'swap_request', jsonb_build_object('plan_id', p.id, 'occurrence_id', o.id, 'assignment_id', a.id, 'swap_request_id', s.id));
  end loop;
  return jsonb_build_object('ok', true);
end $$;

create function schedule_private.swaps() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform schedule_private.actor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'assignment_id', a.id,
    'occurrence_id', o.id, 'plan_id', p.id, 'ministry_name', m.name, 'date', o.date,
    'time', to_char(o.time, 'HH24:MI'), 'position_name', pos.name, 'requester_name', u.full_name,
    'reason', s.reason, 'can_cancel', s.requester_user_id = auth.uid(),
    'can_accept', s.requester_user_id <> auth.uid() and schedule_private.eligible(o.ministry_id, a.position_id, auth.uid())
      and schedule_private.conflict(auth.uid(), o.date, o.id) is null
      and not exists(select 1 from public.schedule_occurrence_assignments x where x.occurrence_id = o.id and x.user_id = auth.uid() and x.status in ('pending','confirmed')))
    order by o.date, s.created_at)
    from public.swap_requests s join public.schedule_occurrence_assignments a on a.id = s.assignment_id
    join public.schedule_occurrences o on o.id = s.occurrence_id join public.schedule_plans p on p.id = o.plan_id
    join public.ministries m on m.id = o.ministry_id join public.ministry_positions pos on pos.id = a.position_id
    join public.users u on u.id = s.requester_user_id
    where s.status = 'pending' and p.status = 'published' and a.status in ('pending','confirmed')
      and a.user_id = s.requester_user_id and o.date >= (clock_timestamp() at time zone 'America/Sao_Paulo')::date
      and (s.requester_user_id = auth.uid() or schedule_private.eligible(o.ministry_id, a.position_id, auth.uid()))), '[]'::jsonb);
end $$;

-- The exposed endpoints are invokers; privileged implementations live outside
-- the Data API schemas and explicitly authorize the current Auth subject.
create function public.monthly_schedule_list() returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.list_plans(); $$;
create function public.monthly_schedule_detail(p_plan_id uuid) returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.detail(p_plan_id); $$;
create function public.monthly_schedule_save_draft(p_plan_id uuid, p_ministry_id uuid, p_reference_month date, p_occurrences jsonb, p_expected_revision text) returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.save_draft(p_plan_id, p_ministry_id, p_reference_month, p_occurrences, p_expected_revision); $$;
create function public.monthly_schedule_publish(p_plan_id uuid, p_expected_revision text) returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.publish(p_plan_id, p_expected_revision); $$;
create function public.monthly_schedule_save_occurrence(p_occurrence_id uuid, p_date date, p_time text, p_title text, p_notes text, p_assignments jsonb, p_expected_revision text) returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.save_occurrence(p_occurrence_id, p_date, p_time, p_title, p_notes, p_assignments, p_expected_revision); $$;
create function public.monthly_schedule_add_occurrence(p_plan_id uuid, p_date date, p_time text, p_title text, p_notes text, p_assignments jsonb, p_expected_revision text) returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.add_occurrence(p_plan_id, p_date, p_time, p_title, p_notes, p_assignments, p_expected_revision); $$;
create function public.monthly_schedule_participate(p_assignment_id uuid, p_action text, p_reason text default null) returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.participate(p_assignment_id, p_action, p_reason); $$;
create function public.monthly_schedule_accept_swap(p_swap_id uuid) returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.accept_swap(p_swap_id); $$;
create function public.monthly_schedule_swaps() returns jsonb language sql security invoker set search_path = '' as $$ select schedule_private.swaps(); $$;

revoke all on all functions in schema schedule_private from public, anon, authenticated;
grant execute on function schedule_private.can_read(uuid),
  schedule_private.list_plans(), schedule_private.detail(uuid), schedule_private.save_draft(uuid,uuid,date,jsonb,text),
  schedule_private.publish(uuid,text), schedule_private.save_occurrence(uuid,date,text,text,text,jsonb,text), schedule_private.add_occurrence(uuid,date,text,text,text,jsonb,text),
  schedule_private.participate(uuid,text,text), schedule_private.accept_swap(uuid), schedule_private.swaps() to authenticated;
revoke all on function public.monthly_schedule_list(), public.monthly_schedule_detail(uuid),
  public.monthly_schedule_save_draft(uuid,uuid,date,jsonb,text), public.monthly_schedule_publish(uuid,text),
  public.monthly_schedule_save_occurrence(uuid,date,text,text,text,jsonb,text), public.monthly_schedule_add_occurrence(uuid,date,text,text,text,jsonb,text), public.monthly_schedule_participate(uuid,text,text),
  public.monthly_schedule_accept_swap(uuid), public.monthly_schedule_swaps() from public, anon, authenticated;
grant execute on function public.monthly_schedule_list(), public.monthly_schedule_detail(uuid),
  public.monthly_schedule_save_draft(uuid,uuid,date,jsonb,text), public.monthly_schedule_publish(uuid,text),
  public.monthly_schedule_save_occurrence(uuid,date,text,text,text,jsonb,text), public.monthly_schedule_add_occurrence(uuid,date,text,text,text,jsonb,text), public.monthly_schedule_participate(uuid,text,text),
  public.monthly_schedule_accept_swap(uuid), public.monthly_schedule_swaps() to authenticated;

revoke all on public.schedule_plans, public.schedule_occurrences, public.schedule_occurrence_assignments, public.swap_requests from public, anon, authenticated;
grant select on public.schedule_plans, public.schedule_occurrences, public.schedule_occurrence_assignments to authenticated;
create policy monthly_plans_read on public.schedule_plans for select to authenticated using(schedule_private.can_read(id));
create policy monthly_occurrences_read on public.schedule_occurrences for select to authenticated using(schedule_private.can_read(plan_id));
create policy monthly_assignments_read on public.schedule_occurrence_assignments for select to authenticated using(exists(select 1 from public.schedule_occurrences o where o.id = occurrence_id and schedule_private.can_read(o.plan_id)));

-- Profile email/phone and privileged fields remain readable only by their owner;
-- names required for a schedule are returned explicitly by the authorized detail RPC.
grant select, delete on public.blocked_dates to authenticated;
grant insert(user_id, date, reason), update(date, reason) on public.blocked_dates to authenticated;
alter table public.blocked_dates add constraint blocked_dates_reason_length check(length(reason) <= 500) not valid;
create policy blocked_dates_read_own on public.blocked_dates for select to authenticated using(user_id = (select auth.uid()));
create policy blocked_dates_create_own on public.blocked_dates for insert to authenticated with check(user_id = (select auth.uid()));
create policy blocked_dates_update_own on public.blocked_dates for update to authenticated using(user_id = (select auth.uid())) with check(user_id = (select auth.uid()));
create policy blocked_dates_delete_own on public.blocked_dates for delete to authenticated using(user_id = (select auth.uid()));
grant select on public.notifications to authenticated;
grant update(read) on public.notifications to authenticated;
create policy notifications_read_own on public.notifications for select to authenticated using(user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated using(user_id = (select auth.uid())) with check(user_id = (select auth.uid()));
notify pgrst, 'reload schema';
