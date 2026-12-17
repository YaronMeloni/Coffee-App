-- Dialed cloud saving: run this once in Supabase → SQL Editor → New query → Run.
-- Safe to run again (it only creates what is missing).
--
-- One table holds every synced record (beans, brews, settings) as JSON, so new
-- app fields never need a database change. Row Level Security makes each
-- person's records visible only to them.

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bean', 'brew', 'settings')),
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  -- When the record was last changed on a device (decides which edit wins).
  updated_at timestamptz not null,
  -- When the server last received it (lets devices fetch only what changed).
  server_updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

create index if not exists records_user_server_updated_idx
  on public.records (user_id, server_updated_at);

create or replace function public.records_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;

drop trigger if exists records_touch on public.records;
create trigger records_touch
  before insert or update on public.records
  for each row execute function public.records_touch();

alter table public.records enable row level security;

drop policy if exists "Read own records" on public.records;
create policy "Read own records" on public.records
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Add own records" on public.records;
create policy "Add own records" on public.records
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Change own records" on public.records;
create policy "Change own records" on public.records
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Remove own records" on public.records;
create policy "Remove own records" on public.records
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;

-- Lets a signed-in person delete their own account (and, through the cascade,
-- every record they saved).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
