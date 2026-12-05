-- Run as database owner after the monthly migration. Fictitious fixtures only;
-- the final ROLLBACK removes every fixture and notification.
begin;

do $$
declare
  leader_a uuid := gen_random_uuid(); leader_b uuid := gen_random_uuid();
  member_a uuid := gen_random_uuid(); member_b uuid := gen_random_uuid();
  member_c uuid := gen_random_uuid(); outsider uuid := gen_random_uuid(); admin_id uuid := gen_random_uuid();
  ministry_a uuid := gen_random_uuid(); ministry_b uuid := gen_random_uuid();
  position_a uuid := gen_random_uuid(); position_b uuid := gen_random_uuid();
begin
  perform set_config('test.leader_a', leader_a::text, true);
  perform set_config('test.leader_b', leader_b::text, true);
  perform set_config('test.member_a', member_a::text, true);
  perform set_config('test.member_b', member_b::text, true);
  perform set_config('test.member_c', member_c::text, true);
  perform set_config('test.outsider', outsider::text, true);
  perform set_config('test.admin', admin_id::text, true);
  perform set_config('test.ministry_a', ministry_a::text, true);
  perform set_config('test.ministry_b', ministry_b::text, true);
  perform set_config('test.position_a', position_a::text, true);
  perform set_config('test.position_b', position_b::text, true);
  insert into auth.users(id, email) select x, x::text || '@example.invalid'
    from unnest(array[leader_a,leader_b,member_a,member_b,member_c,outsider,admin_id]) x;
  update public.users set full_name = 'Fictitious ' || left(id::text,8) where id = any(array[leader_a,leader_b,member_a,member_b,member_c,outsider,admin_id]);
  update public.users set access_role = 'admin' where id = admin_id;
  insert into public.ministries(id,name) values(ministry_a,'Fixture A ' || ministry_a),(ministry_b,'Fixture B ' || ministry_b);
  insert into public.ministry_positions(id,ministry_id,name) values(position_a,ministry_a,'Fixture position A'),(position_b,ministry_b,'Fixture position B');
  insert into public.ministry_members(ministry_id,user_id,is_leader) values
    (ministry_a,leader_a,true),(ministry_a,member_a,false),(ministry_a,member_b,false),(ministry_a,member_c,false),
    (ministry_b,leader_b,true),(ministry_b,member_a,false);
  insert into public.ministry_member_capabilities(member_id,ministry_id,position_id)
    select id,ministry_id,case when ministry_id = ministry_a then position_a else position_b end
    from public.ministry_members where ministry_id in (ministry_a,ministry_b) and not is_leader;
  insert into public.blocked_dates(user_id,date,reason) values(member_a,'2099-01-02','Fixture warning'),(member_a,'2099-01-03','Fixture soft warning');
end $$;

set local role anon;
do $$ begin
  begin perform public.monthly_schedule_list(); raise exception 'FAIL anon RPC'; exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$
declare d jsonb; d2 jsonb; occurrences jsonb;
begin
  occurrences := jsonb_build_array(
    jsonb_build_object('date','2099-01-01','assignments',jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a')))),
    jsonb_build_object('date','2099-01-02','time',null,'title',null,'notes',null,
    'assignments',jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a')))));
  d := public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-01-01',occurrences, null);
  perform set_config('test.plan_a',d->>'id',true);
  perform set_config('test.occurrence_a',d->'occurrences'->0->>'id',true);
  perform set_config('test.assignment_a',d->'occurrences'->0->'assignments'->0->>'id',true);
  if d->>'status' <> 'draft' or not exists(select 1 from jsonb_array_elements(d->'warnings') w where w->>'kind' = 'blocked') then raise exception 'FAIL draft warning'; end if;
  d2 := public.monthly_schedule_save_draft((d->>'id')::uuid,current_setting('test.ministry_a')::uuid,'2099-01-01',occurrences, (public.monthly_schedule_detail((d->>'id')::uuid)->>'revision'));
  if d2->'occurrences'->0->>'id' <> current_setting('test.occurrence_a') or d2->'occurrences'->0->'assignments'->0->>'id' <> current_setting('test.assignment_a') then raise exception 'FAIL draft identifiers changed'; end if;
  if d->>'revision' is null or d->>'revision' <> d2->>'revision' then raise exception 'FAIL deterministic draft revision'; end if;
  perform set_config('TimeZone','Asia/Tokyo',true);
  if (public.monthly_schedule_detail((d->>'id')::uuid)->>'revision') <> d->>'revision' then raise exception 'FAIL timezone changed revision'; end if;
  perform set_config('TimeZone','UTC',true);
  -- Two editing tabs: the later write changes content before the first publishes.
  d := public.monthly_schedule_save_draft((d2->>'id')::uuid,current_setting('test.ministry_a')::uuid,'2099-01-01',
    jsonb_set(occurrences,'{0,title}','"New draft title"'),d2->>'revision');
  if d->>'revision' = d2->>'revision' then raise exception 'FAIL draft edit revision unchanged'; end if;
  begin
    perform public.monthly_schedule_publish((d->>'id')::uuid,d2->>'revision');
    raise exception 'FAIL stale draft published';
  exception when raise_exception then if sqlerrm <> 'A escala mudou. Recarregue antes de salvar.' then raise; end if; end;
  begin
    perform public.monthly_schedule_save_draft((d->>'id')::uuid,current_setting('test.ministry_a')::uuid,'2099-01-01',occurrences,d2->>'revision');
    raise exception 'FAIL stale draft overwrote';
  exception when raise_exception then if sqlerrm <> 'A escala mudou. Recarregue antes de salvar.' then raise; end if; end;
  begin
    perform public.monthly_schedule_save_draft((d->>'id')::uuid,current_setting('test.ministry_a')::uuid,'2099-01-01',occurrences,null);
    raise exception 'FAIL missing revision overwrote';
  exception when raise_exception then if sqlerrm <> 'A escala mudou. Recarregue antes de salvar.' then raise; end if; end;
  d := public.monthly_schedule_save_draft((d->>'id')::uuid,current_setting('test.ministry_a')::uuid,'2099-01-01',occurrences,d->>'revision');
  begin
    perform public.monthly_schedule_save_draft(null,current_setting('test.ministry_b')::uuid,'2099-02-01','[]', null);
    raise exception 'FAIL cross ministry management'; exception when insufficient_privilege then null;
  end;
  begin
    perform public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-02-01',
      jsonb_build_array(jsonb_build_object('date','2099-02-02','assignments',jsonb_build_array(jsonb_build_object('user_id',current_setting('test.outsider'),'position_id',current_setting('test.position_a'))))), null);
    raise exception 'FAIL nonmember assignment'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-02-01',
      jsonb_build_array(jsonb_build_object('date','2099-02-02','assignments',jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_b'))))), null);
    raise exception 'FAIL cross ministry capability'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-02-01',jsonb_build_array(jsonb_build_object('date','2099-03-02','assignments','[]'::jsonb)), null);
    raise exception 'FAIL outside month'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-02-01',jsonb_build_array(jsonb_build_object('date','2099-02-02','time','24:00','assignments','[]'::jsonb)), null);
    raise exception 'FAIL invalid time'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-02-01',jsonb_build_array(jsonb_build_object('date','2099-02-02','assignments','{}'::jsonb)), null);
    raise exception 'FAIL nonarray assignments'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-02-01',
      jsonb_build_array(jsonb_build_object('date','2099-02-02','title',jsonb_build_object('unexpected',true),'assignments','[]'::jsonb)), null);
    raise exception 'FAIL nonstring title'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.monthly_schedule_save_draft(null,current_setting('test.ministry_a')::uuid,'2099-02-01',
      jsonb_build_array(jsonb_build_object('date','2099-02-02','assignments',jsonb_build_array(
        jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a')),
        jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a'))))), null);
    raise exception 'FAIL duplicate user'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    insert into public.schedule_plans(ministry_id,reference_month,created_by_user_id) values(current_setting('test.ministry_a')::uuid,'2099-02-01',auth.uid());
    raise exception 'FAIL direct schedule write'; exception when insufficient_privilege then null;
  end;
  begin
    perform schedule_private.notify(auth.uid(),'forged','general','{}');
    raise exception 'FAIL internal helper callable'; exception when insufficient_privilege then null;
  end;
  begin
    perform schedule_private.can_manage(current_setting('test.ministry_a')::uuid);
    raise exception 'FAIL unnecessary helper execute'; exception when insufficient_privilege then null;
  end;
  begin
    perform schedule_private.revision(current_setting('test.plan_a')::uuid);
    raise exception 'FAIL revision helper callable'; exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', current_setting('test.member_a'), true);
do $$ begin
  if exists(select 1 from public.schedule_plans where id = current_setting('test.plan_a')::uuid) then raise exception 'FAIL member sees draft'; end if;
  begin perform public.monthly_schedule_detail(current_setting('test.plan_a')::uuid); raise exception 'FAIL draft detail'; exception when insufficient_privilege then null; end;
  if exists(select 1 from public.users where id = current_setting('test.leader_a')::uuid) then raise exception 'FAIL private email/profile'; end if;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.admin'), true);
do $$ begin
  begin perform public.monthly_schedule_detail(current_setting('test.plan_a')::uuid); raise exception 'FAIL admin sees private draft'; exception when insufficient_privilege then null; end;
end $$;

-- Draft A does not reserve its people. B publishes the same user and day.
select set_config('request.jwt.claim.sub', current_setting('test.leader_b'), true);
do $$ declare d jsonb; begin
  d := public.monthly_schedule_save_draft(null,current_setting('test.ministry_b')::uuid,'2099-01-01',jsonb_build_array(jsonb_build_object('date','2099-01-02','time','20:00','assignments',jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_b'))))), null);
  perform set_config('test.plan_b',d->>'id',true);
  perform public.monthly_schedule_publish((d->>'id')::uuid, (public.monthly_schedule_detail((d->>'id')::uuid)->>'revision'));
end $$;

reset role;
select set_config('test.before_publish_notifications',(select count(*)::text from public.notifications where user_id = current_setting('test.member_a')::uuid),true);
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$ declare d jsonb; begin
  begin perform public.monthly_schedule_publish(current_setting('test.plan_a')::uuid, (public.monthly_schedule_detail(current_setting('test.plan_a')::uuid)->>'revision')); raise exception 'FAIL daily cross ministry conflict'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  d := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  if d->>'status' <> 'draft' or not exists(select 1 from jsonb_array_elements(d->'warnings') w where w->>'kind' = 'conflict') then raise exception 'FAIL rejected publish state/warning'; end if;
  -- Move to a different day, leaving the blocked date as a soft warning only.
  d := public.monthly_schedule_save_draft(current_setting('test.plan_a')::uuid,current_setting('test.ministry_a')::uuid,'2099-01-01',jsonb_build_array(jsonb_build_object('date','2099-01-03','assignments',jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a'))))), (public.monthly_schedule_detail(current_setting('test.plan_a')::uuid)->>'revision'));
  perform set_config('test.occurrence_a',d->'occurrences'->0->>'id',true);
  perform set_config('test.assignment_a',d->'occurrences'->0->'assignments'->0->>'id',true);
end $$;
reset role;
do $$ begin
  if (select count(*) from public.notifications where user_id = current_setting('test.member_a')::uuid) <> current_setting('test.before_publish_notifications')::integer then raise exception 'FAIL failed publication leaked notification'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
select public.monthly_schedule_publish(current_setting('test.plan_a')::uuid, (public.monthly_schedule_detail(current_setting('test.plan_a')::uuid)->>'revision'))->>'status';
reset role;
select set_config('test.after_publish_notifications',(select count(*)::text from public.notifications where user_id = current_setting('test.member_a')::uuid),true);
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
select public.monthly_schedule_publish(current_setting('test.plan_a')::uuid, null)->>'status';
reset role;
do $$ begin
  if (select count(*) from public.notifications where user_id = current_setting('test.member_a')::uuid) <> current_setting('test.after_publish_notifications')::integer then raise exception 'FAIL repeated publication duplicated notification'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.outsider'), true);
do $$ begin
  begin perform public.monthly_schedule_detail(current_setting('test.plan_a')::uuid); raise exception 'FAIL outsider published detail'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.member_a'), true);
do $$ declare d jsonb; begin
  d := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  if d->'members' <> '[]'::jsonb then raise exception 'FAIL member roster exposed'; end if;
  perform public.monthly_schedule_participate(current_setting('test.assignment_a')::uuid,'confirm');
  perform public.monthly_schedule_participate(current_setting('test.assignment_a')::uuid,'request_swap','Fixture reason');
  d := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  if d->'occurrences'->0->'assignments'->0->>'status' <> 'pending' then raise exception 'FAIL swap did not reset confirmation'; end if;
  perform set_config('test.swap_a',d->'occurrences'->0->'assignments'->0->>'pending_swap_id',true);
  perform public.monthly_schedule_participate(current_setting('test.assignment_a')::uuid,'cancel_swap');
  if exists(select 1 from jsonb_array_elements(public.monthly_schedule_swaps()) x where x->>'id' = current_setting('test.swap_a')) then raise exception 'FAIL cancelled swap listed'; end if;
  perform public.monthly_schedule_participate(current_setting('test.assignment_a')::uuid,'request_swap','Fixture reason 2');
  d := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  perform set_config('test.swap_a',d->'occurrences'->0->'assignments'->0->>'pending_swap_id',true);
  perform set_config('test.stale_swap_revision',d->>'revision',true);
  begin perform public.monthly_schedule_accept_swap(current_setting('test.swap_a')::uuid); raise exception 'FAIL requester accepts'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$ begin
  -- Leaders must also have the capability to take a swap.
  begin perform public.monthly_schedule_accept_swap(current_setting('test.swap_a')::uuid); raise exception 'FAIL leader bypasses capability'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.member_b'), true);
do $$ begin
  if not exists(select 1 from jsonb_array_elements(public.monthly_schedule_swaps()) x where x->>'id' = current_setting('test.swap_a') and (x->>'can_accept')::boolean) then raise exception 'FAIL eligible swap list'; end if;
  perform public.monthly_schedule_accept_swap(current_setting('test.swap_a')::uuid);
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.member_c'), true);
do $$ begin
  begin perform public.monthly_schedule_accept_swap(current_setting('test.swap_a')::uuid); raise exception 'FAIL second acceptance won'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$ declare d jsonb; begin
  -- The leader loaded the original requester before a replacement accepted.
  -- A title edit carrying that old full team must never undo the accepted swap.
  begin
    perform public.monthly_schedule_save_occurrence(current_setting('test.occurrence_a')::uuid,'2099-01-03',null,'Stale title',null,
      jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a'))),current_setting('test.stale_swap_revision'));
    raise exception 'FAIL stale team reverted accepted swap';
  exception when raise_exception then if sqlerrm <> 'A escala mudou. Recarregue antes de salvar.' then raise; end if; end;
  begin
    perform public.monthly_schedule_add_occurrence(current_setting('test.plan_a')::uuid,'2099-01-06',null,null,null,'[]',current_setting('test.stale_swap_revision'));
    raise exception 'FAIL stale add accepted';
  exception when raise_exception then if sqlerrm <> 'A escala mudou. Recarregue antes de salvar.' then raise; end if; end;
  d := public.monthly_schedule_detail(current_setting('test.plan_a')::uuid);
  if d->'occurrences'->0->'assignments'->0->>'user_id' <> current_setting('test.member_b')
    or d->'occurrences'->0->'assignments'->0->>'status' <> 'pending'
    or jsonb_array_length(d->'occurrences') <> 1
    or d->'occurrences'->0->>'title' is not null then raise exception 'FAIL stale request changed persisted data'; end if;
  perform set_config('test.pre_confirmation_revision',d->>'revision',true);
end $$;
reset role;
do $$ begin
  if not exists(select 1 from public.swap_requests where id = current_setting('test.swap_a')::uuid and requester_user_id = current_setting('test.member_a')::uuid and accepted_by_user_id = current_setting('test.member_b')::uuid and status = 'approved') then raise exception 'FAIL original requester lost'; end if;
  if not exists(select 1 from public.schedule_occurrence_assignments where id = current_setting('test.assignment_a')::uuid and user_id = current_setting('test.member_b')::uuid and status = 'pending' and confirmed_at is null) then raise exception 'FAIL replacement confirmation'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.member_a'), true);
do $$ begin
  begin perform public.monthly_schedule_participate(current_setting('test.assignment_a')::uuid,'confirm'); raise exception 'FAIL former owner confirms'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.member_b'), true);
select public.monthly_schedule_participate(current_setting('test.assignment_a')::uuid,'confirm');

select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$ declare d jsonb; begin
  begin
    perform public.monthly_schedule_save_occurrence(current_setting('test.occurrence_a')::uuid,'2099-01-03',null,'Stale confirmation title',null,
      jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_b'),'position_id',current_setting('test.position_a'))),current_setting('test.pre_confirmation_revision'));
    raise exception 'FAIL stale edit ignored confirmation';
  exception when raise_exception then if sqlerrm <> 'A escala mudou. Recarregue antes de salvar.' then raise; end if; end;
  d := public.monthly_schedule_save_occurrence(current_setting('test.occurrence_a')::uuid,'2099-01-04','19:30','Fixture title','Fixture notes',jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_b'),'position_id',current_setting('test.position_a'))), (public.monthly_schedule_detail((select plan_id from public.schedule_occurrences where id = current_setting('test.occurrence_a')::uuid))->>'revision'));
  if d->'occurrences'->0->'assignments'->0->>'status' <> 'pending' then raise exception 'FAIL changed date retained confirmation'; end if;
  begin
    perform public.monthly_schedule_save_occurrence(current_setting('test.occurrence_a')::uuid,'2099-01-02','08:00',null,null,jsonb_build_array(jsonb_build_object('user_id',current_setting('test.member_a'),'position_id',current_setting('test.position_a'))), (public.monthly_schedule_detail((select plan_id from public.schedule_occurrences where id = current_setting('test.occurrence_a')::uuid))->>'revision'));
    raise exception 'FAIL published save allowed conflict'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;
  end;
  d := public.monthly_schedule_add_occurrence(current_setting('test.plan_a')::uuid,'2099-01-05',null,null,null,'[]', (public.monthly_schedule_detail(current_setting('test.plan_a')::uuid)->>'revision'));
  if jsonb_array_length(d->'occurrences') <> 2 then raise exception 'FAIL add empty occurrence'; end if;
  begin perform public.monthly_schedule_add_occurrence(current_setting('test.plan_a')::uuid,'2099-01-05',null,null,null,'[]', (public.monthly_schedule_detail(current_setting('test.plan_a')::uuid)->>'revision')); raise exception 'FAIL duplicate ministry date'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  d := public.monthly_schedule_save_occurrence(current_setting('test.occurrence_a')::uuid,'2099-01-04','19:30',null,null,'[]', (public.monthly_schedule_detail((select plan_id from public.schedule_occurrences where id = current_setting('test.occurrence_a')::uuid))->>'revision'));
  if d->'occurrences'->0->'assignments'->0->>'status' <> 'declined' then raise exception 'FAIL removed assignment history'; end if;
end $$;

-- Past rows are seeded by the owner to verify that today's RPC cannot alter history.
reset role;
do $$ declare p uuid; o uuid; a uuid; begin
  insert into public.schedule_plans(ministry_id,reference_month,created_by_user_id,status,published_at)
    values(current_setting('test.ministry_a')::uuid,'2000-01-01',current_setting('test.leader_a')::uuid,'published','2000-01-01T00:00:00Z') returning id into p;
  insert into public.schedule_occurrences(plan_id,ministry_id,date) values(p,current_setting('test.ministry_a')::uuid,'2000-01-02') returning id into o;
  insert into public.schedule_occurrence_assignments(occurrence_id,ministry_id,user_id,position_id)
    values(o,current_setting('test.ministry_a')::uuid,current_setting('test.member_a')::uuid,current_setting('test.position_a')::uuid) returning id into a;
  perform set_config('test.past_occurrence',o::text,true); perform set_config('test.past_assignment',a::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.leader_a'), true);
do $$ begin
  begin perform public.monthly_schedule_save_occurrence(current_setting('test.past_occurrence')::uuid,'2000-01-02',null,null,null,'[]', (public.monthly_schedule_detail((select plan_id from public.schedule_occurrences where id = current_setting('test.past_occurrence')::uuid))->>'revision')); raise exception 'FAIL historical edit'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.member_a'), true);
do $$ begin
  begin perform public.monthly_schedule_participate(current_setting('test.past_assignment')::uuid,'confirm'); raise exception 'FAIL historical confirm'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.monthly_schedule_participate(current_setting('test.past_assignment')::uuid,'request_swap'); raise exception 'FAIL historical swap'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  insert into public.blocked_dates(user_id,date,reason) values(auth.uid(),'2099-03-01','Own block');
  update public.blocked_dates set reason = 'Own change' where user_id = auth.uid() and date = '2099-03-01';
  delete from public.blocked_dates where user_id = auth.uid() and date = '2099-03-01';
  begin insert into public.blocked_dates(user_id,date) values(current_setting('test.member_b')::uuid,'2099-03-01'); raise exception 'FAIL blocked date forged owner'; exception when insufficient_privilege then null; end;
  update public.notifications set read = true where user_id = auth.uid();
  begin update public.notifications set title = 'Forged'; raise exception 'FAIL notification content mutable'; exception when insufficient_privilege then null; end;
  if exists(select 1 from public.notifications where user_id <> auth.uid()) then raise exception 'FAIL notifications leak'; end if;
end $$;

reset role;
do $$ declare f record; begin
  -- Every mutation uses precisely the same serialization key and wall-clock date.
  for f in select proname,prosrc from pg_proc where pronamespace = 'schedule_private'::regnamespace
    and proname in ('save_draft','publish','save_occurrence','add_occurrence','participate','accept_swap') loop
    if f.prosrc not like '%pg_advisory_xact_lock(650216042)%' or f.prosrc not like '%clock_timestamp()%' then raise exception 'FAIL missing shared lock/wall clock: %',f.proname; end if;
  end loop;
end $$;
rollback;
