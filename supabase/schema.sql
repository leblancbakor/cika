-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Each person can only read and write their own rows.

create table if not exists public.words (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id      uuid not null,
  data    jsonb,            -- the word; null means it was deleted
  updated bigint not null,  -- ms timestamp of the last change, used to pick the newest edit
  primary key (user_id, id)
);

create table if not exists public.meta (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data    jsonb not null,   -- category list and practice history
  updated bigint not null
);

alter table public.words enable row level security;
alter table public.meta  enable row level security;

drop policy if exists "own words" on public.words;
create policy "own words" on public.words
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own meta" on public.meta;
create policy "own meta" on public.meta
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
