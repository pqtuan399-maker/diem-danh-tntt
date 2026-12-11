create table if not exists public.liturgical_days (
  liturgical_day date primary key,
  liturgical_title text not null default '',
  liturgical_rank text,
  liturgical_color text,
  readings text,
  notes text,
  raw_text text not null default '',
  source_url text not null,
  source_month text not null,
  synced_at timestamptz not null default now()
);
alter table public.liturgical_days enable row level security;
drop policy if exists liturgical_days_authenticated_read on public.liturgical_days;
create policy liturgical_days_authenticated_read on public.liturgical_days for select to authenticated using (true);
revoke all on public.liturgical_days from anon, authenticated;
grant select on public.liturgical_days to authenticated;
grant all on public.liturgical_days to service_role;
