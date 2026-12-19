-- One-time upgrade (December 18, 2026): food lists, saved lists, calendar reminders, private pins and phone notifications.
-- Run upgrades/2026-12-18-profiles.sql first if you haven't. Then paste this into Supabase SQL Editor and Run once.
begin;
-- New kinds of entries: food and drinks, saved packing lists, and calendar reminders.
alter table public.records drop constraint records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('pin','hunt','fish','trip','gear','job','task','food','list','event'));

-- Who can see an entry: everyone in the crew, unless its data has "see", a list of people.
-- An empty list means only the person who made it. They always see their own.
create function public.can_see(by uuid, data jsonb) returns boolean
language sql stable set search_path = '' as $$
  select by = auth.uid() or coalesce(jsonb_typeof(data->'see'), '') <> 'array' or (data->'see') ? (auth.uid()::text)
$$;
revoke execute on function public.can_see from public, anon;
grant execute on function public.can_see to authenticated;
drop policy read on public.records;
create policy read on public.records for select to authenticated
  using (public.is_member(crew_id) and public.can_see(created_by, data));
drop policy edit on public.records;
create policy edit on public.records for update to authenticated
  using (public.is_member(crew_id) and public.can_see(created_by, data)) with check (public.is_member(crew_id));
drop policy del on public.records;
create policy del on public.records for delete to authenticated
  using (public.is_member(crew_id) and public.can_see(created_by, data) and (created_by = auth.uid() or public.is_owner(crew_id)));

-- A photo can be seen by whoever added it, or by anyone who can see an entry it belongs to.
-- So the photos on a secret pin stay as secret as the pin.
drop policy "crew sees photos" on storage.objects;
create policy "crew sees photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] in (select crew_id::text from public.members where user_id = auth.uid())
    and (owner_id = auth.uid()::text or exists (select 1 from public.records r where r.crew_id::text = (storage.foldername(name))[1] and r.data->'photos' ? name)));

-- Phone notifications: one row per phone that turned them on, with that person's reminder choices.
create table public.push_subs (
  endpoint text primary key check (char_length(endpoint) < 1000),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  sub jsonb not null check (pg_column_size(sub) < 4000),
  prefs jsonb not null default '{}' check (pg_column_size(prefs) < 20000),
  updated_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
create policy own on public.push_subs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subs to authenticated;
commit;
