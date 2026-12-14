-- Customer feedback after a visit. The till shows a QR code for each payment; the customer scans it,
-- rates the visit and can leave a comment. A shop-wide link also works (for a counter card or NFC tag).
-- Happy customers can be pointed to the shop's Google review page, if the owner adds one.

alter table public.businesses
  add column review_url text check (review_url is null or (char_length(review_url) <= 500 and review_url ~ '^https://'));
grant insert (review_url), update (review_url) on public.businesses to authenticated;

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- One response per payment.
  payment_id uuid unique references public.payments (id) on delete set null,
  staff_id uuid references public.staff (id) on delete set null,
  staff_name text check (char_length(staff_name) between 1 and 80),
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) between 1 and 1000),
  lang text not null default 'en' check (lang in ('en', 'ar', 'ur', 'hi')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index feedback_business_idx on public.feedback (business_id, created_at desc);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
-- Customers write through the server (service role). Owners read, and mark as read.
grant select on public.feedback to authenticated;
grant update (read_at) on public.feedback to authenticated;
create policy "Owners read feedback" on public.feedback
  for select to authenticated using (public.owns_business(business_id));
create policy "Owners mark feedback read" on public.feedback
  for update to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));
create policy "Support reads feedback" on public.feedback
  for select to authenticated using (public.has_support_access(business_id));
