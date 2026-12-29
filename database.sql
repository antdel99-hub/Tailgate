-- Tailgate database. In Supabase: SQL Editor > New query > paste all of this > Run. Run it once.
begin;

create table public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique,
  owner uuid not null references auth.users on delete cascade,
  solo boolean not null default false   -- a personal map: a crew of one that nobody can join
);
create table public.members (
  crew_id uuid not null references public.crews on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  photo text check (char_length(photo) < 200),   -- profile picture, the same on every crew they're in
  primary key (crew_id, user_id)
);
create table public.records (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  kind text not null check (kind in ('pin','hunt','fish','trip','gear','job','task','food','list','event')),
  title text not null check (char_length(title) between 1 and 200),
  data jsonb not null default '{}' check (pg_column_size(data) < 20000),
  created_by uuid default auth.uid() references auth.users on delete set null,
  updated_at timestamptz not null default now()
);
create index on public.records (crew_id, updated_at desc);
-- One row per person: only the latest position is ever kept, never a trail.
create table public.locations (
  user_id uuid primary key default auth.uid(),
  crew_id uuid not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  acc real,
  fix_at timestamptz not null,
  expires_at timestamptz not null,
  foreign key (crew_id, user_id) references public.members on delete cascade
);

create function public.is_member(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where crew_id = c and user_id = auth.uid())
$$;
create function public.is_owner(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crews where id = c and owner = auth.uid())
$$;
-- 6-digit invite code not already in use.
create function public.new_code() returns text
language sql volatile set search_path = '' as $$
  select x from (select lpad(floor(random() * 1000000)::int::text, 6, '0') x from generate_series(1, 50)) s
  where not exists (select 1 from public.crews where code = s.x) limit 1
$$;
create function public.create_crew(crew_name text, my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.crews (name, code, owner)
    values (trim(crew_name), public.new_code(), auth.uid()) returning id into c;
  insert into public.members values (c, auth.uid(), trim(my_name));
  return c;
end $$;
-- Your personal map, made the first time you open it.
create or replace function public.my_map() returns uuid
language plpgsql security definer set search_path = '' as $
declare c uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into c from public.crews where owner = auth.uid() and solo;
  if c is not null then return c; end if;
  insert into public.crews (name, code, owner, solo)
    values ('My map', 'solo-' || gen_random_uuid(), auth.uid(), true) returning id into c;
  insert into public.members values (c, auth.uid(),
    coalesce((select name from public.members where user_id = auth.uid() limit 1), 'Me'));
  return c;
end $;-- Wrong codes are counted so 6 digits can't be guessed: 10 misses locks joining for an hour.
create table public.join_tries (
  user_id uuid not null default auth.uid(),
  at timestamptz not null default now()
);
create function public.join_crew(invite text, my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from public.join_tries where at < now() - interval '1 hour';
  if (select count(*) from public.join_tries where user_id = auth.uid()) >= 10 then
    raise exception 'Too many wrong codes. Try again in an hour.'; end if;
  select id into c from public.crews where code = regexp_replace(invite, '\D', '', 'g');
  if c is null then insert into public.join_tries default values; return null; end if;
  insert into public.members values (c, auth.uid(), trim(my_name))
    on conflict (crew_id, user_id) do update set name = excluded.name;
  return c;
end $$;
-- Removing someone also changes the invite code, so the old one cannot let them back in.
create function public.remove_member(c uuid, person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(c) or person = auth.uid() then raise exception 'Not allowed'; end if;
  delete from public.members where crew_id = c and user_id = person;
  update public.crews set code = public.new_code() where id = c;
end $$;
-- Anyone can change their own name; only the owner can rename the crew.
create function public.edit_crew(c uuid, crew_name text, my_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(c) then raise exception 'Not allowed'; end if;
  update public.members set name = trim(my_name) where crew_id = c and user_id = auth.uid();
  if public.is_owner(c) then update public.crews set name = trim(crew_name) where id = c; end if;
end $$;
-- Change your own name and picture in all your crews at once. The picture must be in your own folder.
create function public.edit_profile(my_name text, my_photo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if my_photo is not null and my_photo not like 'avatars/' || auth.uid()::text || '/%' then raise exception 'Not allowed'; end if;
  update public.members set name = trim(my_name), photo = my_photo where user_id = auth.uid();
end $$;
-- Who can see an entry: everyone in the crew, unless its data has "see", a list of people.
-- An empty list means only the person who made it. They always see their own.
create function public.can_see(by uuid, data jsonb) returns boolean
language sql stable set search_path = '' as $$
  select by = auth.uid() or coalesce(jsonb_typeof(data->'see'), '') <> 'array' or (data->'see') ? (auth.uid()::text)
$$;
create function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch before update on public.records for each row execute function public.touch();

alter table public.crews enable row level security;
alter table public.members enable row level security;
alter table public.records enable row level security;
alter table public.locations enable row level security;
alter table public.join_tries enable row level security;

create policy read on public.crews for select to authenticated using (public.is_member(id));
create policy del on public.crews for delete to authenticated using (owner = auth.uid());
create policy read on public.members for select to authenticated using (public.is_member(crew_id));
create policy leave on public.members for delete to authenticated
  using (user_id = auth.uid() and not public.is_owner(crew_id));
create policy read on public.records for select to authenticated
  using (public.is_member(crew_id) and public.can_see(created_by, data));
create policy add on public.records for insert to authenticated
  with check (public.is_member(crew_id) and created_by = auth.uid());
create policy edit on public.records for update to authenticated
  using (public.is_member(crew_id) and public.can_see(created_by, data)) with check (public.is_member(crew_id));
create policy del on public.records for delete to authenticated
  using (public.is_member(crew_id) and public.can_see(created_by, data) and (created_by = auth.uid() or public.is_owner(crew_id)));
create policy read on public.locations for select to authenticated
  using (user_id = auth.uid() or (public.is_member(crew_id) and expires_at > now()));
create policy add on public.locations for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(crew_id) and expires_at < now() + interval '13 hours');
create policy edit on public.locations for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_member(crew_id) and expires_at < now() + interval '13 hours');
create policy del on public.locations for delete to authenticated using (user_id = auth.uid());

-- Photos: private, one folder per crew. Only that crew can add them; whoever added one, or the crew owner, can delete it.
-- A photo can be seen by whoever added it, or by anyone who can see an entry it belongs to, so a secret pin's photos stay secret.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', false, 5242880, array['image/jpeg']);
create policy "crew sees photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] in (select crew_id::text from public.members where user_id = auth.uid())
    and (owner_id = auth.uid()::text or exists (select 1 from public.records r where r.crew_id::text = (storage.foldername(name))[1] and r.data->'photos' ? name)));
create policy "crew adds photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] in (select crew_id::text from public.members where user_id = auth.uid()));
create policy "photo deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (owner_id = auth.uid()::text
    or (storage.foldername(name))[1] in (select id::text from public.crews where owner = auth.uid())));
-- Profile pictures: avatars/<person>/..., seen by anyone who shares a crew with that person; only they can add their own.
create policy "crewmates see faces" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] in
    (select o.user_id::text from public.members o join public.members m on m.crew_id = o.crew_id where m.user_id = auth.uid()));
create policy "add own face" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] = auth.uid()::text);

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

-- Each person's own choices that follow them to every device: for now, how their Home is laid out. Only they can see or change it.
create table public.prefs (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  home jsonb not null default '{}' check (pg_column_size(home) < 4000),
  updated_at timestamptz not null default now()
);
alter table public.prefs enable row level security;
create policy own on public.prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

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

revoke all on public.crews, public.members, public.records, public.locations from anon, authenticated;
grant select, insert, update, delete on public.push_subs to authenticated;
grant select, insert, update on public.prefs to authenticated;
grant select, delete on public.crews, public.members to authenticated;
grant select, delete, insert, update (title, data) on public.records to authenticated;
grant select, insert, update, delete on public.locations to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_member, public.is_owner, public.create_crew,
  public.join_crew, public.edit_crew, public.remove_member, public.edit_profile, public.can_see, public.my_map to authenticated;
commit;
