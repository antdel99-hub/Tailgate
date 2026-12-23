-- One-time upgrade (December 23, 2026): Customize Home follows each person to every phone and computer they sign in on.
-- Paste into Supabase SQL Editor and Run once. New setups don't need this: database.sql already has it.
-- Until it is run, Customize Home still works, but each device keeps its own layout.
begin;
-- Each person's own choices: for now, how their Home is laid out. Only they can see or change it.
create table if not exists public.prefs (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  home jsonb not null default '{}' check (pg_column_size(home) < 4000),
  updated_at timestamptz not null default now()
);
alter table public.prefs enable row level security;
drop policy if exists own on public.prefs;
create policy own on public.prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.prefs from anon;
grant select, insert, update on public.prefs to authenticated;
commit;
