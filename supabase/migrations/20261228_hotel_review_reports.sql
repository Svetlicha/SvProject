begin;

create table public.hotel_review_reports (
  owner_id uuid not null references auth.users(id) on delete cascade,
  reported_at timestamptz not null,
  hotel text not null check (hotel in ('ALG','GRV','STM','AZR','MLN')),
  platform text not null check (platform in ('booking','google','holidaycheck','tripadvisor')),
  score numeric check (score between 0 and case platform when 'booking' then 10 when 'holidaycheck' then 6 else 5 end),
  summary text not null check (length(summary) between 1 and 4000),
  source_url text not null check (length(source_url) between 1 and 2048),
  primary key (owner_id, reported_at, hotel, platform)
);

alter table public.hotel_review_reports enable row level security;
revoke all on public.hotel_review_reports from public, anon, authenticated;
grant select, insert on public.hotel_review_reports to authenticated;
create policy "Read own review reports" on public.hotel_review_reports
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Add own review reports" on public.hotel_review_reports
  for insert to authenticated with check (owner_id = (select auth.uid()));

commit;
