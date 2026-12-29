-- One-time upgrade for a database set up before December 29, 2026. Paste into Supabase SQL Editor and Run once.
begin;
-- Trail camera photos: one row per photo, under its camera's pin. Whoever can see the pin can see them; only crew members who can see it can add.
create table public.cam_photos (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  pin_id uuid not null references public.records on delete cascade,
  path text not null unique check (char_length(path) < 200),   -- the picture in the photos bucket; its small copy ends in _s.jpg
  sig text not null check (char_length(sig) < 120),            -- tells the same photo apart when a card is loaded twice
  taken_at timestamptz,
  wx jsonb check (pg_column_size(wx) < 1000),                  -- the weather at that spot and hour
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (pin_id, sig)
);
create index on public.cam_photos (pin_id, taken_at desc);
create index on public.cam_photos (crew_id);
alter table public.cam_photos enable row level security;
-- The look-up in records only finds pins this person may see, so a secret pin's camera photos stay secret.
create policy read on public.cam_photos for select to authenticated
  using (exists (select 1 from public.records r where r.id = pin_id));
-- The path carries who uploaded it, so nobody can list someone else's private picture as their own to get to see it.
create policy add on public.cam_photos for insert to authenticated
  with check (created_by = auth.uid() and public.is_member(crew_id) and starts_with(path, crew_id::text || '/cam/' || auth.uid()::text || '/')
    and exists (select 1 from public.records r where r.id = pin_id and r.crew_id = cam_photos.crew_id and r.kind = 'pin'));
create policy edit on public.cam_photos for update to authenticated
  using (public.is_member(crew_id) and (created_by = auth.uid() or public.is_owner(crew_id)));
create policy del on public.cam_photos for delete to authenticated
  using (public.is_member(crew_id) and (created_by = auth.uid() or public.is_owner(crew_id)));
revoke all on public.cam_photos from anon, authenticated;
grant select, insert, delete, update (taken_at, wx) on public.cam_photos to authenticated;
create policy "crew sees camera photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[2] = 'cam'
    and exists (select 1 from public.cam_photos c where c.path = replace(name, '_s.jpg', '.jpg')));
-- Only add camera pictures under your own name.
create policy "own camera folder" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'photos' or coalesce((storage.foldername(name))[2], '') <> 'cam' or (storage.foldername(name))[3] = auth.uid()::text);
commit;
