create table if not exists public.events (
  id text primary key,
  type text not null,
  ts timestamptz not null,
  data jsonb default '{}'::jsonb,
  note text default '',
  by_name text default '',
  deleted boolean default false,
  updated_at timestamptz,
  synced_at timestamptz default now()
);
create index if not exists events_synced_idx on public.events (synced_at);
create or replace function public.touch_synced() returns trigger
language plpgsql as $$ begin new.synced_at = now(); return new; end $$;
drop trigger if exists events_touch on public.events;
create trigger events_touch before insert or update on public.events
for each row execute function public.touch_synced();
alter table public.events enable row level security;
drop policy if exists "family app" on public.events;
create policy "family app" on public.events for all to anon using (true) with check (true);
grant select, insert, update on public.events to anon;
