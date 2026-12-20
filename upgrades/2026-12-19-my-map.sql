-- One-time upgrade (December 19, 2026): a personal map for each person, that only they can see.
-- Paste into Supabase SQL Editor and Run once. New setups don't need this: database.sql already has it.
begin;
-- A personal map is a crew of one, marked solo. Its code is never 6 digits, so nobody can join it.
alter table public.crews add column if not exists solo boolean not null default false;
-- Your personal map, made the first time you open it.
create or replace function public.my_map() returns uuid
language plpgsql security definer set search_path = '' as $$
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
end $$;
revoke execute on function public.my_map from public, anon;
grant execute on function public.my_map to authenticated;
commit;
