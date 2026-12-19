-- ZATCA e-invoicing (Fatoora Phase 2) for Saudi shops.

-- What goes on every receipt as the seller. The owner fills this in under Business info.
create table public.zatca_profiles (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  legal_name text not null check (char_length(legal_name) between 2 and 120),
  vat_number text not null check (vat_number ~ '^3[0-9]{13}3$'),
  cr_number text not null check (cr_number ~ '^[0-9]{10}$'),
  street text not null check (char_length(street) between 2 and 120),
  building text not null check (building ~ '^[0-9]{4}$'),
  district text not null check (char_length(district) between 2 and 80),
  city text not null check (char_length(city) between 2 and 80),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  updated_at timestamptz not null default now()
);
alter table public.zatca_profiles enable row level security;
revoke all on public.zatca_profiles from anon, authenticated;
grant select, insert, update on public.zatca_profiles to authenticated;
create policy zatca_profiles_owner_select on public.zatca_profiles for select to authenticated using (public.owns_business(business_id));
create policy zatca_profiles_owner_insert on public.zatca_profiles for insert to authenticated with check (public.owns_business(business_id));
create policy zatca_profiles_owner_update on public.zatca_profiles for update to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));

-- The shop's registered e-invoicing unit: its key, certificate and invoice chain. Server only.
create table public.zatca_units (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  env text not null check (env in ('sandbox', 'simulation', 'production')),
  private_key_sealed text not null,
  csid_token text not null,
  csid_secret_sealed text not null,
  next_counter integer not null default 1 check (next_counter >= 1),
  last_hash text not null,
  lease_until timestamptz,
  connected_at timestamptz not null default now()
);
alter table public.zatca_units enable row level security;
revoke all on public.zatca_units from anon, authenticated;

-- Every receipt (simplified tax invoice) and credit note, as sent to ZATCA. Kept for six years.
create table public.zatca_documents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  payment_id uuid references public.payments (id) on delete restrict,
  kind text not null check (kind in ('invoice', 'credit')),
  env text not null check (env in ('sandbox', 'simulation', 'production')),
  counter integer not null check (counter >= 1),
  uuid uuid not null unique,
  number text not null check (char_length(number) between 1 and 40),
  hash text not null,
  previous_hash text not null,
  xml text not null,
  qr text not null,
  total numeric(10, 2) not null,
  vat numeric(10, 2) not null,
  issued_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'reported', 'rejected')),
  attempts integer not null default 0,
  last_error text check (char_length(last_error) <= 2000),
  reported_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, counter),
  unique (payment_id, kind)
);
create index zatca_documents_pending_idx on public.zatca_documents (business_id) where status = 'pending';
alter table public.zatca_documents enable row level security;
revoke all on public.zatca_documents from anon, authenticated;
grant select on public.zatca_documents to authenticated;
create policy zatca_documents_owner_select on public.zatca_documents for select to authenticated using (public.owns_business(business_id));

-- One worker at a time per shop builds the invoice chain (counter and previous hash must follow on).
create or replace function public.zatca_take_lease(p_business uuid, p_seconds integer default 60)
returns boolean language sql security definer set search_path = '' as $$
  with taken as (
    update public.zatca_units
       set lease_until = now() + make_interval(secs => least(greatest(p_seconds, 5), 300))
     where business_id = p_business and (lease_until is null or lease_until < now())
    returning 1
  )
  select exists (select 1 from taken);
$$;
create or replace function public.zatca_release_lease(p_business uuid)
returns void language sql security definer set search_path = '' as $$
  update public.zatca_units set lease_until = null where business_id = p_business;
$$;
revoke all on function public.zatca_take_lease(uuid, integer), public.zatca_release_lease(uuid) from public, anon, authenticated;
grant execute on function public.zatca_take_lease(uuid, integer), public.zatca_release_lease(uuid) to service_role;

-- Whether the shop is connected, for its own dashboard (no secrets).
create or replace function public.zatca_status(p_business uuid)
returns table (env text, connected_at timestamptz, pending bigint, rejected bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.owns_business(p_business) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select u.env, u.connected_at,
      (select count(*) from public.zatca_documents d where d.business_id = p_business and d.status = 'pending'),
      (select count(*) from public.zatca_documents d where d.business_id = p_business and d.status = 'rejected')
    from public.zatca_units u where u.business_id = p_business;
end $$;
revoke all on function public.zatca_status(uuid) from public, anon;
grant execute on function public.zatca_status(uuid) to authenticated;
