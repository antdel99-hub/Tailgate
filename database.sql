-- Tailgate database. In Supabase: SQL Editor > New query > paste all of this > Run. Run it once.
begin;

create table public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique,
  owner uuid not null references auth.users on delete cascade
);
create table public.members (
  crew_id uuid not null references public.crews on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  primary key (crew_id, user_id)
);
create table public.records (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  kind text not null check (kind in ('pin','hunt','fish','trip','gear','job','task')),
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
create function public.new_code() returns text
language sql volatile set search_path = '' as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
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
create function public.join_crew(invite text, my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into c from public.crews where code = upper(trim(invite));
  if c is null then raise exception 'That invite code did not match a crew'; end if;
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
create function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch before update on public.records for each row execute function public.touch();

alter table public.crews enable row level security;
alter table public.members enable row level security;
alter table public.records enable row level security;
alter table public.locations enable row level security;

create policy read on public.crews for select to authenticated using (public.is_member(id));
create policy del on public.crews for delete to authenticated using (owner = auth.uid());
create policy read on public.members for select to authenticated using (public.is_member(crew_id));
create policy leave on public.members for delete to authenticated
  using (user_id = auth.uid() and not public.is_owner(crew_id));
create policy read on public.records for select to authenticated using (public.is_member(crew_id));
create policy add on public.records for insert to authenticated
  with check (public.is_member(crew_id) and created_by = auth.uid());
create policy edit on public.records for update to authenticated
  using (public.is_member(crew_id)) with check (public.is_member(crew_id));
create policy del on public.records for delete to authenticated
  using (public.is_member(crew_id) and (created_by = auth.uid() or public.is_owner(crew_id)));
create policy read on public.locations for select to authenticated
  using (user_id = auth.uid() or (public.is_member(crew_id) and expires_at > now()));
create policy add on public.locations for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(crew_id) and expires_at < now() + interval '13 hours');
create policy edit on public.locations for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_member(crew_id) and expires_at < now() + interval '13 hours');
create policy del on public.locations for delete to authenticated using (user_id = auth.uid());

revoke all on public.crews, public.members, public.records, public.locations from anon, authenticated;
grant select, delete on public.crews, public.members to authenticated;
grant select, delete, insert, update (title, data) on public.records to authenticated;
grant select, insert, update, delete on public.locations to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_member, public.is_owner, public.create_crew,
  public.join_crew, public.remove_member to authenticated;
commit;
