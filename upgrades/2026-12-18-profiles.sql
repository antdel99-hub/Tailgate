-- One-time upgrade for a database set up before profile pictures were added (December 18, 2026). Paste into Supabase SQL Editor and Run once.
begin;
-- Each person's profile picture, kept on every crew they're in.
alter table public.members add column photo text check (char_length(photo) < 200);
-- Change your own name and picture in all your crews at once. The picture must be in your own folder.
create function public.edit_profile(my_name text, my_photo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if my_photo is not null and my_photo not like 'avatars/' || auth.uid()::text || '/%' then raise exception 'Not allowed'; end if;
  update public.members set name = trim(my_name), photo = my_photo where user_id = auth.uid();
end $$;
revoke execute on function public.edit_profile from public, anon;
grant execute on function public.edit_profile to authenticated;
-- Profile pictures: avatars/<person>/..., seen by anyone who shares a crew with that person; only they can add their own.
create policy "crewmates see faces" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] in
    (select o.user_id::text from public.members o join public.members m on m.crew_id = o.crew_id where m.user_id = auth.uid()));
create policy "add own face" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] = auth.uid()::text);
commit;
