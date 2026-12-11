-- Where a shop is: decides the currency prices are quoted in and the assistant's local time.
alter table public.businesses
  add column country text not null default 'GB' check (country in ('GB', 'SA'));

-- Owners choose it themselves, like their other shop details.
grant insert (country) on public.businesses to authenticated;
grant update (country) on public.businesses to authenticated;
