-- One-time upgrade for a database set up before December 18, 2026. Paste into Supabase SQL Editor and Run once.
-- New setups don't need this: database.sql already has it.
begin;
create or replace function public.new_code() returns text
language sql volatile set search_path = '' as $$
  select x from (select lpad(floor(random() * 1000000)::int::text, 6, '0') x from generate_series(1, 50)) s
  where not exists (select 1 from public.crews where code = s.x) limit 1
$$;
create table public.join_tries (
  user_id uuid not null default auth.uid(),
  at timestamptz not null default now()
);
alter table public.join_tries enable row level security;
create or replace function public.join_crew(invite text, my_name text) returns uuid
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
create function public.edit_crew(c uuid, crew_name text, my_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(c) then raise exception 'Not allowed'; end if;
  update public.members set name = trim(my_name) where crew_id = c and user_id = auth.uid();
  if public.is_owner(c) then update public.crews set name = trim(crew_name) where id = c; end if;
end $$;
revoke execute on function public.new_code, public.edit_crew from public, anon;
grant execute on function public.edit_crew to authenticated;
-- Existing crews get a 6-digit code.
update public.crews set code = public.new_code() where code !~ '^[0-9]{6}$';
commit;
