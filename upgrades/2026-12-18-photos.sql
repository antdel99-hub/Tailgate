-- One-time upgrade for a database set up before photos were added (December 18, 2026). Paste into Supabase SQL Editor and Run once.
begin;
-- Photos: private, one folder per crew. Only that crew can see or add them; whoever added one, or the crew owner, can delete it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', false, 5242880, array['image/jpeg']);
create policy "crew sees photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] in (select crew_id::text from public.members where user_id = auth.uid()));
create policy "crew adds photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] in (select crew_id::text from public.members where user_id = auth.uid()));
create policy "photo deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (owner_id = auth.uid()::text
    or (storage.foldername(name))[1] in (select id::text from public.crews where owner = auth.uid())));
commit;
