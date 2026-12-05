-- Direct client access remains authenticated and constrained by row ownership.
-- No table shape or retained catalog/reservation data is replaced.
revoke all on public.rooms, public.room_reservations, public.songs from anon, authenticated;

alter table public.room_reservations
  add constraint reservations_finite_window check (isfinite(start_at) and isfinite(end_at)),
  add constraint reservations_purpose_length check (length(purpose) <= 200);

alter table public.songs
  add constraint songs_title_length check (length(btrim(title)) between 1 and 200),
  add constraint songs_artist_length check (length(artist) <= 200),
  add constraint songs_key_length check (length(key) <= 12),
  add constraint songs_bpm_range check (bpm is null or bpm between 1 and 400),
  add constraint songs_lyrics_url_safe check (
    lyrics_url is null or (length(lyrics_url) <= 2048 and lyrics_url ~* '^https?://[^[:space:]]+$')
  );

grant select on public.rooms, public.room_reservations, public.songs to authenticated;
grant insert (room_id, reserved_by, start_at, end_at, purpose, category)
  on public.room_reservations to authenticated;
grant update (room_id, start_at, end_at, purpose, category, status)
  on public.room_reservations to authenticated;
grant insert (title, artist, key, bpm, category, lyrics_url) on public.songs to authenticated;
grant update (title, artist, key, bpm, category, lyrics_url) on public.songs to authenticated;

create policy rooms_authenticated_read on public.rooms for select to authenticated
  using ((select auth.uid()) is not null);
create policy reservations_authenticated_read on public.room_reservations for select to authenticated
  using ((select auth.uid()) is not null);
create policy reservations_create_own on public.room_reservations for insert to authenticated
  with check (reserved_by = (select auth.uid()) and status = 'active');
create policy reservations_edit_authorized on public.room_reservations for update to authenticated
  using (
    reserved_by = (select auth.uid()) or exists (
      select 1 from public.users where id = (select auth.uid()) and access_role = 'admin'
    )
  )
  with check (
    reserved_by = (select auth.uid()) or exists (
      select 1 from public.users where id = (select auth.uid()) and access_role = 'admin'
    )
  );

create policy songs_authenticated_read on public.songs for select to authenticated
  using ((select auth.uid()) is not null);
create policy songs_manager_create on public.songs for insert to authenticated
  with check (
    exists (select 1 from public.users where id = (select auth.uid()) and access_role = 'admin')
    or exists (select 1 from public.ministry_members where user_id = (select auth.uid()) and is_leader)
  );
create policy songs_manager_edit on public.songs for update to authenticated
  using (
    exists (select 1 from public.users where id = (select auth.uid()) and access_role = 'admin')
    or exists (select 1 from public.ministry_members where user_id = (select auth.uid()) and is_leader)
  )
  with check (
    exists (select 1 from public.users where id = (select auth.uid()) and access_role = 'admin')
    or exists (select 1 from public.ministry_members where user_id = (select auth.uid()) and is_leader)
  );
