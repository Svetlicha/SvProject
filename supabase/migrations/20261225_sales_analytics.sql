begin;

create table public.sales_analytics (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  archive text not null check (length(archive) between 1 and 12000000),
  updated_at timestamptz not null default now()
);

alter table public.sales_analytics enable row level security;
revoke all on public.sales_analytics from public, anon, authenticated;
grant select, insert, update on public.sales_analytics to authenticated;
create policy "Own sales analytics" on public.sales_analytics
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create trigger set_sales_analytics_updated_at
before update on public.sales_analytics
for each row execute function public.set_updated_at();

commit;
