-- Run as database owner after 20261207033556_add_monthly_days_atomically.
-- All Auth users, plans and notifications are fictitious and rolled back.
begin;

do $$
declare
  leader_a uuid := gen_random_uuid(); leader_a_other uuid := gen_random_uuid(); leader_b uuid := gen_random_uuid();
  member_a uuid := gen_random_uuid(); member_b uuid := gen_random_uuid(); outsider uuid := gen_random_uuid();
  ministry_a uuid := gen_random_uuid(); ministry_b uuid := gen_random_uuid();
  position_a uuid := gen_random_uuid(); position_b uuid := gen_random_uuid();
begin
  perform set_config('test.leader_a', leader_a::text, true);
  perform set_config('test.leader_a_other', leader_a_other::text, true);
  perform set_config('test.leader_b', leader_b::text, true);
  perform set_config('test.member_a', member_a::text, true);
  perform set_config('test.member_b', member_b::text, true);
  perform set_config('test.outsider', outsider::text, true);
  perform set_config('test.ministry_a', ministry_a::text, true);
  perform set_config('test.ministry_b', ministry_b::text, true);
  perform set_config('test.position_a', position_a::text, true);
  perform set_config('test.position_b', position_b::text, true);
  insert into auth.users(id, email) select x, x::text || '@example.invalid'
    from unnest(array[leader_a,leader_a_other,leader_b,member_a,member_b,outsider]) x;
  update public.users set full_name = 'Fictitious ' || left(id::text,8)
    where id = any(array[leader_a,leader_a_other,leader_b,member_a,member_b,outsider]);
  insert into public.ministries(id,name) values(ministry_a,'Fixture days A ' || ministry_a),(ministry_b,'Fixture days B ' || ministry_b);
  insert into public.ministry_positions(id,ministry_id,name) values(position_a,ministry_a,'Fixture position A'),(position_b,ministry_b,'Fixture position B');
  insert into public.ministry_members(ministry_id,user_id,is_leader) values
    (ministry_a,leader_a,true),(ministry_a,leader_a_other,true),(ministry_a,member_a,false),(ministry_a,member_b,false),
    (ministry_b,leader_b,true),(ministry_b,member_a,false);
  insert into public.ministry_member_capabilities(member_id,ministry_id,position_id)
    select id,ministry_id,case when ministry_id = ministry_a then position_a else position_b end
    from public.ministry_members where ministry_id in (ministry_a,ministry_b) and not is_leader;
  insert into public.blocked_dates(user_id,date,reason) values(member_a,'2099-01-04','Fixture soft warning');
end $$;

-- A different ministry already reserves member A on January 12.
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_b'), true);
do $$ declare d jsonb; begin
  d := public.monthly_schedule_save_draft(null,current_setting('test.ministry_b')::uuid,'2099-01-01',
    jsonb_build_array(jsonb_build_object('date','2099-01-12','assignments',jsonb_build_array(
      jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_b'))))),null);
  perform public.monthly_schedule_publish((d->>'id')::uuid,d->>'revision');
end $$;

select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$ declare d jsonb; begin
  d := public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-01-01',
    jsonb_build_array(jsonb_build_object('date','2099-01-02','time','08:00','title','Original day','notes','Preserve this team',
      'assignments',jsonb_build_array(
        jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a')),
        jsonb_build_object('user_id',current_setting('test.member_b'),'position_id',current_setting('test.position_a'))))),null);
  d := public.monthly_schedule_publish((d->>'id')::uuid,d->>'revision');
  perform set_config('test.plan_a',d->>'id',true);
  perform set_config('test.original_occurrence',d->'occurrences'->0->>'id',true);
  perform set_config('test.original_assignment',
    (select a->>'id' from jsonb_array_elements(d->'occurrences'->0->'assignments') a
      where a->>'user_id' = current_setting('test.member_a')),true);
  d := public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-02-01','[]',null);
  perform set_config('test.draft_plan',d->>'id',true);
  perform set_config('test.draft_revision',d->>'revision',true);
end $$;

-- Context distinguishes no plan, the author's own draft and a published plan.
do $$ declare month date; d jsonb; begin
  d := public.monthly_schedule_context(current_setting('test.ministry_a')::uuid,'2099-03-01');
  if d is distinct from jsonb_build_object('plan',null::jsonb) then raise exception 'FAIL context without a plan'; end if;
  d := public.monthly_schedule_context(current_setting('test.ministry_a')::uuid,'2099-02-01');
  if d is distinct from jsonb_build_object('plan',public.monthly_schedule_detail(current_setting('test.draft_plan')::uuid))
    or d->'plan'->>'status' <> 'draft' then raise exception 'FAIL context for own draft'; end if;
  d := public.monthly_schedule_context(current_setting('test.ministry_a')::uuid,'2099-01-01');
  if d is distinct from jsonb_build_object('plan',public.monthly_schedule_detail(current_setting('test.plan_a')::uuid))
    or d->'plan'->>'status' <> 'published' then raise exception 'FAIL context for published plan'; end if;
  foreach month in array array[null::date,'2099-03-02'::date,'infinity'::date] loop
    begin
      perform public.monthly_schedule_context(current_setting('test.ministry_a')::uuid,month);
      raise exception 'FAIL context accepted invalid month';
    exception when raise_exception then if sqlerrm <> 'Mês inválido.' then raise; end if; end;
  end loop;
  begin
    perform public.monthly_schedule_context(current_setting('test.ministry_b')::uuid,'2099-01-01');
    raise exception 'FAIL context for another ministry';
  exception when insufficient_privilege then null; end;
end $$;

-- Another leader of A can read its published plan, but not the author's draft.
select set_config('request.jwt.claim.sub', current_setting('test.leader_a_other'), true);
do $$ declare d jsonb; begin
  d := public.monthly_schedule_context(current_setting('test.ministry_a')::uuid,'2099-01-01');
  if d->'plan'->>'id' is distinct from current_setting('test.plan_a') then raise exception 'FAIL second leader published context'; end if;
  begin
    perform public.monthly_schedule_context(current_setting('test.ministry_a')::uuid,'2099-02-01');
    raise exception 'FAIL context exposed another author draft';
  exception when raise_exception then
    if sqlerrm <> 'Já existe um rascunho privado deste ministério neste mês. O autor precisa concluir ou publicar o planejamento.' then raise; end if;
  end;
  begin
    perform schedule_private.plan_context(current_setting('test.ministry_a')::uuid,'2099-02-01');
    raise exception 'FAIL private context exposed another author draft';
  exception when raise_exception then
    if sqlerrm <> 'Já existe um rascunho privado deste ministério neste mês. O autor precisa concluir ou publicar o planejamento.' then raise; end if;
  end;
end $$;

select set_config('request.jwt.claim.sub', current_setting('test.member_a'), true);
select public.monthly_schedule_participate(current_setting('test.original_assignment')::uuid,'confirm')->>'ok';

-- Snapshot complete persisted rows, including confirmed_at, before adding days.
reset role;
do $$ begin
  perform set_config('test.original_rows',(select jsonb_build_object('occurrence',to_jsonb(o),
    'assignments',(select jsonb_agg(to_jsonb(a) order by a.id)
      from public.schedule_occurrence_assignments a where a.occurrence_id = o.id))::text
    from public.schedule_occurrences o where o.id = current_setting('test.original_occurrence')::uuid),true);
  perform set_config('test.before_add_notifications',(select count(*)::text from public.notifications
    where data->>'plan_id' = current_setting('test.plan_a')),true);
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$ declare before_detail jsonb; d jsonb; original jsonb; begin
  before_detail := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  perform set_config('test.stale_revision',before_detail->>'revision',true);
  d := public.monthly_schedule_add_occurrences(current_setting('test.plan_a')::uuid,
    jsonb_build_array(
      jsonb_build_object('date','2099-01-04','time','19:30','title','First added day','notes',null,'assignments',jsonb_build_array(
        jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a')),
        jsonb_build_object('user_id',current_setting('test.member_b'),'position_id',current_setting('test.position_a')))),
      jsonb_build_object('date','2099-01-06','time',null,'title',null,'notes','Second added day','assignments',jsonb_build_array(
        jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a'))))),before_detail->>'revision');
  if jsonb_array_length(d->'occurrences') <> 3 or d->>'status' <> 'published'
    or d->>'id' <> current_setting('test.plan_a') or d->>'can_manage' <> 'true'
    or not(d ?& array['members','positions','warnings','revision']) then
    raise exception 'FAIL complete detail after two additions'; end if;
  if d is distinct from public.monthly_schedule_detail(current_setting('test.plan_a')::uuid)
    or d->>'revision' is null or d->>'revision' = before_detail->>'revision' then
    raise exception 'FAIL final detail/revision'; end if;
  select o into original from jsonb_array_elements(d->'occurrences') o
    where o->>'id' = current_setting('test.original_occurrence');
  if original is distinct from before_detail->'occurrences'->0 then raise exception 'FAIL existing occurrence/team changed'; end if;
  if not exists(select 1 from jsonb_array_elements(d->'warnings') w
    where w->>'kind' = 'blocked' and w->>'date' = '2099-01-04') then
    raise exception 'FAIL soft warning missing from complete detail'; end if;
  perform set_config('test.success_revision',d->>'revision',true);
end $$;

reset role;
do $$ declare rows_now jsonb; begin
  select jsonb_build_object('occurrence',to_jsonb(o),
    'assignments',(select jsonb_agg(to_jsonb(a) order by a.id)
      from public.schedule_occurrence_assignments a where a.occurrence_id = o.id)) into rows_now
    from public.schedule_occurrences o where o.id = current_setting('test.original_occurrence')::uuid;
  if rows_now is distinct from current_setting('test.original_rows')::jsonb then
    raise exception 'FAIL persisted IDs/team/confirmation changed'; end if;
  if not exists(select 1 from public.schedule_occurrence_assignments
    where id = current_setting('test.original_assignment')::uuid and status = 'confirmed' and confirmed_at is not null) then
    raise exception 'FAIL original confirmation missing'; end if;
  if (select count(*) from public.notifications where data->>'plan_id' = current_setting('test.plan_a'))
    <> current_setting('test.before_add_notifications')::integer + 3 then
    raise exception 'FAIL expected exactly three new assignment notifications'; end if;
  if (select count(*) from public.notifications n
    join public.schedule_occurrence_assignments a on a.id::text = n.data->>'assignment_id' and a.user_id = n.user_id
    join public.schedule_occurrences o on o.id = a.occurrence_id and o.id::text = n.data->>'occurrence_id'
    where o.plan_id = current_setting('test.plan_a')::uuid and o.date in ('2099-01-04','2099-01-06')
      and n.data->>'plan_id' = current_setting('test.plan_a') and n.type = 'schedule' and n.title = 'Nova ocorrência de escala') <> 3 then
    raise exception 'FAIL notification references/recipients'; end if;
  if exists(select 1 from public.schedule_occurrence_assignments a
    join public.schedule_occurrences o on o.id = a.occurrence_id
    where o.plan_id = current_setting('test.plan_a')::uuid and o.date in ('2099-01-04','2099-01-06')
      and (a.status <> 'pending' or a.confirmed_at is not null)) then raise exception 'FAIL new team must start pending'; end if;
  perform set_config('test.notifications_after_success',(select coalesce(jsonb_agg(to_jsonb(n) order by n.id),'[]'::jsonb)::text
    from public.notifications n where n.user_id in (current_setting('test.member_a')::uuid,current_setting('test.member_b')::uuid)),true);
end $$;

-- Every second-day failure must undo the first valid day, assignments and notices.
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$
declare
  c record; before_detail jsonb; assignment_a jsonb; first_day jsonb;
begin
  assignment_a := jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a')));
  first_day := jsonb_build_object('date','2099-01-08','assignments',assignment_a);
  for c in select * from (values
    ('outside month',jsonb_build_object('date','2099-02-01','assignments',assignment_a),'A data deve pertencer ao mês do planejamento.'),
    ('other ministry conflict',jsonb_build_object('date','2099-01-12','assignments',assignment_a),'Conflito:%'),
    ('duplicate batch day',first_day,'Já existe uma ocorrência deste ministério nesta data.'),
    ('existing day',jsonb_build_object('date','2099-01-02','assignments','[]'::jsonb),'Já existe uma ocorrência deste ministério nesta data.'),
    ('invalid time',jsonb_build_object('date','2099-01-09','time','24:00','assignments',assignment_a),'Horário inválido; use HH:mm.'),
    ('missing team',jsonb_build_object('date','2099-01-09'),'Equipe inválida.'),
    ('nonarray team',jsonb_build_object('date','2099-01-09','assignments','{}'::jsonb),'Equipe inválida.'),
    ('wrong ministry position',jsonb_build_object('date','2099-01-09','assignments',jsonb_build_array(
      jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_b')))),
      'Integrante ou função não habilitados neste ministério.'),
    ('nonmember assignment',jsonb_build_object('date','2099-01-09','assignments',jsonb_build_array(
      jsonb_build_object('user_id',current_setting('test.outsider'),'position_id',current_setting('test.position_a')))),
      'Integrante ou função não habilitados neste ministério.'),
    ('duplicate person',jsonb_build_object('date','2099-01-09','assignments',assignment_a || assignment_a),'A pessoa só pode participar uma vez por ocorrência.'),
    ('null occurrence','null'::jsonb,'Ocorrência inválida.'),
    ('array occurrence','[]'::jsonb,'Ocorrência inválida.'),
    ('missing date',jsonb_build_object('assignments',assignment_a),'Data ou informações da ocorrência inválidas.'),
    ('nonstring date',jsonb_build_object('date',20990109,'assignments',assignment_a),'Data ou informações da ocorrência inválidas.'),
    ('noncanonical date',jsonb_build_object('date','2099-1-9','assignments',assignment_a),'Data ou informações da ocorrência inválidas.'),
    ('nonstring time',jsonb_build_object('date','2099-01-09','time',1930,'assignments',assignment_a),'Data ou informações da ocorrência inválidas.'),
    ('nonstring title',jsonb_build_object('date','2099-01-09','title',true,'assignments',assignment_a),'Data ou informações da ocorrência inválidas.'),
    ('nonstring notes',jsonb_build_object('date','2099-01-09','notes','[]'::jsonb,'assignments',assignment_a),'Data ou informações da ocorrência inválidas.')
  ) cases(label,second_day,expected_error) loop
    before_detail := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
    begin
      perform public.monthly_schedule_add_occurrences(current_setting('test.plan_a')::uuid,
        jsonb_build_array(first_day,c.second_day),before_detail->>'revision');
      raise exception 'FAIL accepted second-day error: %',c.label;
    exception when raise_exception then
      if sqlerrm not like c.expected_error then raise exception 'FAIL unexpected error for %: %',c.label,sqlerrm; end if;
    end;
    if public.monthly_schedule_detail(current_setting('test.plan_a')::uuid) is distinct from before_detail then
      raise exception 'FAIL partial change after %',c.label; end if;
  end loop;
end $$;

-- PostgreSQL casting errors also roll back a previously valid first day.
do $$ declare c record; before_detail jsonb; first_day jsonb; begin
  before_detail := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  first_day := jsonb_build_object('date','2099-01-08','assignments',jsonb_build_array(
    jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a'))));
  for c in select * from (values
    ('invalid calendar date',jsonb_build_object('date','2099-01-32','assignments','[]'::jsonb),'22008'),
    ('invalid user UUID',jsonb_build_object('date','2099-01-09','assignments',jsonb_build_array(
      jsonb_build_object('user_id','not-a-uuid','position_id',current_setting('test.position_a')))),'22P02')
  ) cases(label,second_day,expected_code) loop
    begin
      perform public.monthly_schedule_add_occurrences(current_setting('test.plan_a')::uuid,
        jsonb_build_array(first_day,c.second_day),before_detail->>'revision');
      raise exception 'FAIL accepted invalid cast: %',c.label;
    exception when others then
      if sqlstate <> c.expected_code then raise exception 'FAIL unexpected cast error for %: % %',c.label,sqlstate,sqlerrm; end if;
    end;
    if public.monthly_schedule_detail(current_setting('test.plan_a')::uuid) is distinct from before_detail then
      raise exception 'FAIL partial change after casting error: %',c.label; end if;
  end loop;
end $$;

-- Invalid array shapes and limits are rejected even when the caller can manage.
do $$ declare c record; before_detail jsonb; begin
  before_detail := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  for c in select * from (values
    ('SQL null',null::jsonb,'Ocorrências inválidas.'),
    ('JSON null','null'::jsonb,'Ocorrências inválidas.'),
    ('object','{}'::jsonb,'Ocorrências inválidas.'),
    ('scalar','1'::jsonb,'Ocorrências inválidas.'),
    ('empty','[]'::jsonb,'Inclua entre 1 e 31 ocorrências.'),
    ('too many',(select jsonb_agg(jsonb_build_object('date','2099-01-08','assignments','[]'::jsonb)) from generate_series(1,32)),
      'Inclua entre 1 e 31 ocorrências.')
  ) cases(label,payload,expected_error) loop
    begin
      perform public.monthly_schedule_add_occurrences(current_setting('test.plan_a')::uuid,c.payload,before_detail->>'revision');
      raise exception 'FAIL accepted invalid array: %',c.label;
    exception when raise_exception then
      if sqlerrm <> c.expected_error then raise exception 'FAIL unexpected array error for %: %',c.label,sqlerrm; end if;
    end;
    if public.monthly_schedule_detail(current_setting('test.plan_a')::uuid) is distinct from before_detail then
      raise exception 'FAIL changed plan for invalid array: %',c.label; end if;
  end loop;
end $$;

-- Revisions are checked before the first insertion; drafts cannot use this RPC.
do $$ declare revision text; before_detail jsonb; payload jsonb; begin
  before_detail := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  payload := jsonb_build_array(jsonb_build_object('date','2099-01-08','assignments','[]'::jsonb));
  foreach revision in array array[current_setting('test.stale_revision'),null::text,'forged'] loop
    begin
      perform public.monthly_schedule_add_occurrences(current_setting('test.plan_a')::uuid,payload,revision);
      raise exception 'FAIL accepted stale/missing revision';
    exception when raise_exception then
      if sqlerrm <> 'A escala mudou. Recarregue antes de salvar.' then raise; end if;
    end;
  end loop;
  begin
    perform public.monthly_schedule_add_occurrences(current_setting('test.draft_plan')::uuid,
      jsonb_build_array(jsonb_build_object('date','2099-02-02','assignments','[]'::jsonb)),current_setting('test.draft_revision'));
    raise exception 'FAIL accepted draft plan';
  exception when insufficient_privilege then null; end;
  if public.monthly_schedule_detail(current_setting('test.plan_a')::uuid) is distinct from before_detail then
    raise exception 'FAIL stale revision mutated plan'; end if;
end $$;

-- A regular member, another ministry's leader and an outsider cannot append.
do $$ declare actor text; begin
  foreach actor in array array[current_setting('test.member_a'),current_setting('test.leader_b'),current_setting('test.outsider'),''] loop
    perform set_config('request.jwt.claim.sub',actor,true);
    begin
      perform public.monthly_schedule_add_occurrences(current_setting('test.plan_a')::uuid,
        jsonb_build_array(jsonb_build_object('date','2099-01-08','assignments','[]'::jsonb)),current_setting('test.success_revision'));
      raise exception 'FAIL unauthorized caller appended';
    exception when insufficient_privilege then null; end;
    begin
      perform public.monthly_schedule_context(current_setting('test.ministry_a')::uuid,'2099-01-01');
      raise exception 'FAIL unauthorized caller read monthly context';
    exception when insufficient_privilege then null; end;
  end loop;
end $$;

set local role anon;
do $$ begin
  begin
    perform public.monthly_schedule_add_occurrences(current_setting('test.plan_a')::uuid,'[]',current_setting('test.success_revision'));
    raise exception 'FAIL anon public RPC';
  exception when insufficient_privilege then null; end;
  begin
    perform schedule_private.add_occurrences(current_setting('test.plan_a')::uuid,'[]',current_setting('test.success_revision'));
    raise exception 'FAIL anon private RPC';
  exception when insufficient_privilege then null; end;
  begin
    perform public.monthly_schedule_context(current_setting('test.ministry_a')::uuid,'2099-01-01');
    raise exception 'FAIL anon public context RPC';
  exception when insufficient_privilege then null; end;
  begin
    perform schedule_private.plan_context(current_setting('test.ministry_a')::uuid,'2099-01-01');
    raise exception 'FAIL anon private context RPC';
  exception when insufficient_privilege then null; end;
end $$;

-- Historical plans are owner-seeded only to exercise the reused future-day rule.
reset role;
do $$ declare p uuid; begin
  insert into public.schedule_plans(ministry_id,reference_month,created_by_user_id,status,published_at)
    values(current_setting('test.ministry_a')::uuid,'2000-01-01',current_setting('test.leader_a')::uuid,'published','2000-01-01T00:00:00Z') returning id into p;
  insert into public.schedule_occurrences(plan_id,ministry_id,date)
    values(p,current_setting('test.ministry_a')::uuid,'2000-01-02');
  perform set_config('test.past_plan',p::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$ declare before_detail jsonb; begin
  before_detail := public.monthly_schedule_detail(current_setting('test.past_plan')::uuid);
  begin
    perform public.monthly_schedule_add_occurrences(current_setting('test.past_plan')::uuid,
      jsonb_build_array(jsonb_build_object('date','2000-01-03','assignments','[]'::jsonb)),before_detail->>'revision');
    raise exception 'FAIL accepted past day';
  exception when raise_exception then
    if sqlerrm <> 'O dia da ocorrência já terminou.' then raise; end if;
  end;
  if public.monthly_schedule_detail(current_setting('test.past_plan')::uuid) is distinct from before_detail then
    raise exception 'FAIL historical plan changed'; end if;
end $$;

reset role;
do $$ declare f record; notices jsonb; begin
  select coalesce(jsonb_agg(to_jsonb(n) order by n.id),'[]'::jsonb) into notices
    from public.notifications n where n.user_id in (current_setting('test.member_a')::uuid,current_setting('test.member_b')::uuid);
  if notices is distinct from current_setting('test.notifications_after_success')::jsonb then
    raise exception 'FAIL failed batch left notifications'; end if;
  if (select count(*) from public.schedule_occurrences where plan_id = current_setting('test.plan_a')::uuid) <> 3
    or (select count(*) from public.schedule_occurrence_assignments a join public.schedule_occurrences o on o.id = a.occurrence_id
      where o.plan_id = current_setting('test.plan_a')::uuid) <> 5 then
    raise exception 'FAIL failed batch left occurrences/assignments'; end if;
  for f in select oid,proname,prosecdef,proconfig,proacl,proowner from pg_proc
    where oid in ('public.monthly_schedule_add_occurrences(uuid,jsonb,text)'::regprocedure,
      'schedule_private.add_occurrences(uuid,jsonb,text)'::regprocedure,
      'public.monthly_schedule_context(uuid,date)'::regprocedure,
      'schedule_private.plan_context(uuid,date)'::regprocedure) loop
    if f.prosecdef <> (f.proname in ('add_occurrences','plan_context'))
      or not coalesce(f.proconfig @> array['search_path=""'],false)
      or has_function_privilege('anon',f.oid,'EXECUTE')
      or not has_function_privilege('authenticated',f.oid,'EXECUTE')
      or exists(select 1 from aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a
        where a.grantee = 0 and a.privilege_type = 'EXECUTE') then
      raise exception 'FAIL RPC security configuration: %',f.proname; end if;
  end loop;
end $$;

rollback;
