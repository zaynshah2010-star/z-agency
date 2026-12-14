-- Takings: barbers log each customer's payment on a shop tablet ("till"), and the owner sees the
-- day's totals and an end-of-day report. The till has no login: it uses a secret link whose hash is
-- stored here, and every till write goes through the server with the service role.

alter table public.staff
  add column commission_percent numeric(5, 2)
    check (commission_percent is null or (commission_percent >= 0 and commission_percent <= 100));

create table public.till_devices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index till_devices_business_idx on public.till_devices (business_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  device_id uuid references public.till_devices (id) on delete set null,
  staff_id uuid references public.staff (id) on delete set null,
  -- Names are copied in, so the record stays readable after a barber or service is removed.
  staff_name text check (char_length(staff_name) between 1 and 80),
  service_id uuid references public.services (id) on delete set null,
  service_name text not null check (char_length(service_name) between 1 and 120),
  amount numeric(10, 2) not null check (amount > 0 and amount <= 100000),
  method text not null check (method in ('cash', 'card')),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text check (char_length(void_reason) between 1 and 200),
  voided_by text check (voided_by in ('till', 'owner')),
  check ((voided_at is null) = (voided_by is null))
);
create index payments_business_day_idx on public.payments (business_id, created_at desc);

alter table public.till_devices enable row level security;
alter table public.payments enable row level security;
revoke all on public.till_devices, public.payments from anon, authenticated;

-- Owners see their tills (never the token hash), name and revoke them, and add one with a hash the
-- server made. The plain link is shown once and never stored.
grant select (id, business_id, name, created_at, last_used_at, revoked_at) on public.till_devices to authenticated;
grant insert (business_id, name, token_hash) on public.till_devices to authenticated;
grant update (name, revoked_at) on public.till_devices to authenticated;
create policy "Owners read their tills" on public.till_devices
  for select to authenticated using (public.owns_business(business_id));
create policy "Owners add tills" on public.till_devices
  for insert to authenticated with check (public.owns_business(business_id));
create policy "Owners rename and revoke tills" on public.till_devices
  for update to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));

-- Owners read payments; nobody edits them. A mistake is voided (below), which stays on record.
grant select on public.payments to authenticated;
create policy "Owners read payments" on public.payments
  for select to authenticated using (public.owns_business(business_id));
create policy "Support reads payments" on public.payments
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads tills" on public.till_devices
  for select to authenticated using (public.has_support_access(business_id));

create or replace function public.void_payment(p_payment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  select business_id into v_business from public.payments where id = p_payment_id and voided_at is null;
  if v_business is null or not public.owns_business(v_business) then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 200 then
    raise exception 'Give a reason (3 to 200 characters)' using errcode = '22023';
  end if;
  update public.payments set voided_at = now(), void_reason = v_reason, voided_by = 'owner' where id = p_payment_id;
end $$;
revoke all on function public.void_payment(uuid, text) from public, anon;
grant execute on function public.void_payment(uuid, text) to authenticated;
