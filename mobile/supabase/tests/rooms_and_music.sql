-- Run against the current schema as a database owner. All fixtures roll back.
begin;

do $$
declare
  member_id uuid := gen_random_uuid();
  leader_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  ministry_id uuid := gen_random_uuid();
  room_id uuid := gen_random_uuid();
  song_id uuid := gen_random_uuid();
begin
  perform set_config('test.member_id', member_id::text, true);
  perform set_config('test.leader_id', leader_id::text, true);
  perform set_config('test.admin_id', admin_id::text, true);
  perform set_config('test.room_id', room_id::text, true);
  perform set_config('test.song_id', song_id::text, true);
  insert into auth.users (id, email) values
    (member_id, member_id::text || '@example.invalid'),
    (leader_id, leader_id::text || '@example.invalid'),
    (admin_id, admin_id::text || '@example.invalid');
  update public.users set access_role = 'admin' where id = admin_id;
  insert into public.ministries (id, name) values (ministry_id, 'Test ' || ministry_id::text);
  insert into public.ministry_members (ministry_id, user_id, is_leader)
    values (ministry_id, leader_id, true);
  insert into public.rooms (id, name) values (room_id, 'Test room');
  insert into public.songs (id, title) values (song_id, 'Test song');
end $$;

set local role anon;
do $$ begin
  begin
    perform 1 from public.rooms;
    raise exception 'FAIL: anonymous room access';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.songs;
    raise exception 'FAIL: anonymous song access';
  exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.member_id'), true);
do $$
declare reservation_id uuid;
begin
  if not exists (select 1 from public.rooms where id = current_setting('test.room_id')::uuid) then
    raise exception 'FAIL: authenticated room read';
  end if;
  begin
    insert into public.room_reservations (room_id, reserved_by, start_at, end_at)
    values (current_setting('test.room_id')::uuid, current_setting('test.leader_id')::uuid,
      '2099-01-01 10:00Z', '2099-01-01 11:00Z');
    raise exception 'FAIL: forged reservation owner';
  exception when insufficient_privilege then null; end;

  insert into public.room_reservations (room_id, reserved_by, start_at, end_at, purpose)
  values (current_setting('test.room_id')::uuid, auth.uid(),
    '2099-01-01 10:00Z', '2099-01-01 11:00Z', 'Test reservation') returning id into reservation_id;
  perform set_config('test.reservation_id', reservation_id::text, true);
  begin
    insert into public.room_reservations (room_id, reserved_by, start_at, end_at)
    values (current_setting('test.room_id')::uuid, auth.uid(),
      '2099-01-01 10:30Z', '2099-01-01 11:30Z');
    raise exception 'FAIL: overlapping reservation';
  exception when exclusion_violation then null; end;
  -- Adjacent intervals are allowed.
  insert into public.room_reservations (room_id, reserved_by, start_at, end_at)
  values (current_setting('test.room_id')::uuid, auth.uid(),
    '2099-01-01 11:00Z', '2099-01-01 12:00Z');
  begin
    update public.room_reservations set reserved_by = current_setting('test.leader_id')::uuid
      where id = reservation_id;
    raise exception 'FAIL: mutable reservation owner';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.room_reservations (room_id, reserved_by, start_at, end_at)
    values (current_setting('test.room_id')::uuid, auth.uid(), '2099-01-02 11:00Z', 'infinity');
    raise exception 'FAIL: infinite reservation';
  exception when check_violation then null; end;
  begin
    insert into public.songs (title) values ('Unauthorized song');
    raise exception 'FAIL: member song insert';
  exception when insufficient_privilege then null; end;
  update public.songs set title = 'Unauthorized edit' where id = current_setting('test.song_id')::uuid;
  if found then raise exception 'FAIL: member song update'; end if;
end $$;

select set_config('request.jwt.claim.sub', current_setting('test.leader_id'), true);
do $$ begin
  update public.room_reservations set status = 'cancelled'
    where id = current_setting('test.reservation_id')::uuid;
  if found then raise exception 'FAIL: cancelling another user reservation'; end if;
  insert into public.songs (title, artist, key, bpm, category, lyrics_url)
    values ('Leader song', 'Test artist', 'Bb', 120, 'louvor', 'https://example.invalid/song');
  update public.songs set title = 'Leader edited song' where id = current_setting('test.song_id')::uuid;
  if not found then raise exception 'FAIL: leader song edit'; end if;
  begin
    insert into public.songs (title) values ('   ');
    raise exception 'FAIL: blank song title';
  exception when check_violation then null; end;
  begin
    insert into public.songs (title, lyrics_url) values ('Test', 'javascript:alert(1)');
    raise exception 'FAIL: unsafe song URL';
  exception when check_violation then null; end;
  begin
    insert into public.songs (title, bpm) values ('Test', 0);
    raise exception 'FAIL: invalid song BPM';
  exception when check_violation then null; end;
end $$;

select set_config('request.jwt.claim.sub', current_setting('test.member_id'), true);
do $$ begin
  update public.room_reservations set status = 'cancelled'
    where id = current_setting('test.reservation_id')::uuid;
  if not found then raise exception 'FAIL: own cancellation'; end if;
  -- Cancellation releases the interval.
  insert into public.room_reservations (room_id, reserved_by, start_at, end_at)
  values (current_setting('test.room_id')::uuid, auth.uid(), '2099-01-01 10:00Z', '2099-01-01 11:00Z');
  begin
    update public.room_reservations set status = 'active'
      where id = current_setting('test.reservation_id')::uuid;
    raise exception 'FAIL: reactivating an overlapping reservation';
  exception when exclusion_violation then null; end;
end $$;

select set_config('request.jwt.claim.sub', current_setting('test.admin_id'), true);
do $$ begin
  insert into public.songs (title) values ('Administrator song');
end $$;

rollback;
