-- Subscriptions and access control.
--
-- One subscription per shop, in public.subscriptions. Its status decides what the shop can do:
--   onboarding  new shop: can set up its details and see billing, cannot use the AI
--   trialing    full dashboard, AI within the trial limits, until trial_end
--   active      full dashboard and everything in its package
--   past_due    a payment failed: no AI; billing, subscription and account details stay open
--   cancelled   keeps access until current_period_end, then counts as expired
--   expired     no AI; billing, subscription and account details stay open
--
-- Who can change it
-- * Payment providers, through verified webhooks only. The server checks the signature and then calls a
--   service-role-only function (record_whop_membership, record_whop_payment, apply_billing_event).
-- * Super Admins, through admin_* functions that check the role inside Postgres and write the audit log.
-- * Nobody else. Shop owners can read their own subscription and its history, and have no write access
--   at all, so changing a browser request cannot upgrade a shop.
--
-- Time-based changes (a trial or a cancelled period running out) are applied when access is read, by
-- effective_subscription_status(), so they never depend on a scheduled job. expire_lapsed_subscriptions()
-- then records them in the history; it runs hourly where pg_cron is available.

create type public.subscription_status as enum ('onboarding', 'trialing', 'active', 'past_due', 'cancelled', 'expired');

-- ---------------------------------------------------------------------------
-- The Whop membership records keep their own table under a clearer name.
-- ---------------------------------------------------------------------------
drop function if exists public.business_plan(uuid);
drop function if exists public.admin_shop_billing();
drop function if exists public.admin_set_shop_plan(uuid, text, text);
drop function if exists public.admin_list_subscriptions(integer);
drop function if exists public.admin_link_subscription(uuid, uuid, text);
drop function if exists public.link_subscription_by_email(uuid);

alter table public.subscriptions rename to whop_memberships;
alter table public.whop_memberships rename constraint subscriptions_pkey to whop_memberships_pkey;
alter table public.whop_memberships rename constraint subscriptions_whop_membership_id_key to whop_memberships_whop_membership_id_key;
alter table public.whop_memberships rename constraint subscriptions_business_id_fkey to whop_memberships_business_id_fkey;
alter table public.whop_memberships rename constraint subscriptions_linked_by_check to whop_memberships_linked_by_check;
alter index public.subscriptions_business_idx rename to whop_memberships_business_idx;
alter index public.subscriptions_email_idx rename to whop_memberships_email_idx;
alter policy "Owners read their shop's subscriptions" on public.whop_memberships rename to "Owners read their shop's Whop memberships";

-- ---------------------------------------------------------------------------
-- Subscriptions: one row per shop
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses (id) on delete cascade,
  plan_id public.plan_tier,
  status public.subscription_status not null default 'onboarding',
  billing_provider text not null default 'none',
  provider_customer_id text,
  provider_subscription_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_end timestamptz,
  cancel_at_period_end boolean not null default false,
  -- Access given free of charge by a Super Admin. Payment providers never overwrite it.
  complimentary boolean not null default false,
  -- Newest provider event applied, so an older event delivered late cannot undo a newer one.
  provider_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_provider_check check (billing_provider in ('none', 'manual', 'whop', 'stripe')),
  constraint subscriptions_plan_required check (status in ('onboarding', 'expired') or plan_id is not null),
  constraint subscriptions_onboarding_has_no_provider check (status <> 'onboarding' or billing_provider = 'none'),
  constraint subscriptions_trial_end_required check (status <> 'trialing' or trial_end is not null or billing_provider in ('whop', 'stripe')),
  constraint subscriptions_period_order check (current_period_start is null or current_period_end is null or current_period_end >= current_period_start),
  constraint subscriptions_provider_ids check (billing_provider in ('whop', 'stripe') or (provider_customer_id is null and provider_subscription_id is null)),
  constraint subscriptions_complimentary_is_manual check (not complimentary or billing_provider = 'manual'),
  constraint subscriptions_provider_id_length check (char_length(coalesce(provider_customer_id, '')) <= 255 and char_length(coalesce(provider_subscription_id, '')) <= 255)
);
create unique index subscriptions_provider_ref_idx on public.subscriptions (billing_provider, provider_subscription_id)
  where provider_subscription_id is not null;
create index subscriptions_status_idx on public.subscriptions (status, current_period_end);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;
-- Owners may read their own row. There is no insert, update or delete grant for anyone but the service role.
grant select (id, business_id, plan_id, status, billing_provider, current_period_start, current_period_end, trial_end,
  cancel_at_period_end, complimentary, created_at, updated_at) on public.subscriptions to authenticated;
create policy "Owners read their subscription" on public.subscriptions
  for select to authenticated using (public.owns_business(business_id));

-- ---------------------------------------------------------------------------
-- Subscription history and billing history (append-only)
-- ---------------------------------------------------------------------------
create table public.subscription_events (
  id bigint generated always as identity primary key,
  -- Kept (set to null) if the shop is deleted, so billing records survive.
  business_id uuid references public.businesses (id) on delete set null,
  event_type text not null check (event_type in (
    'created', 'trial_started', 'trial_extended', 'activated', 'reactivated', 'renewed', 'plan_changed', 'past_due',
    'cancellation_scheduled', 'cancellation_withdrawn', 'expired', 'updated', 'payment_succeeded', 'payment_failed',
    'complimentary_granted', 'access_revoked', 'suspended', 'unsuspended', 'provider_update_skipped'
  )),
  from_status public.subscription_status,
  to_status public.subscription_status,
  plan_id public.plan_tier,
  amount_pence integer check (amount_pence is null or amount_pence >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  billing_provider text check (billing_provider is null or billing_provider in ('none', 'manual', 'whop', 'stripe')),
  provider_event_id text check (char_length(coalesce(provider_event_id, '')) <= 255),
  provider_subscription_id text check (char_length(coalesce(provider_subscription_id, '')) <= 255),
  period_end timestamptz,
  actor text not null check (actor in ('system', 'provider', 'admin')),
  admin_user_id uuid,
  reason text check (char_length(coalesce(reason, '')) <= 500),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint subscription_events_admin_actor check ((actor = 'admin') = (admin_user_id is not null))
);
create index subscription_events_business_idx on public.subscription_events (business_id, occurred_at desc, id desc);
create index subscription_events_provider_ref_idx on public.subscription_events (billing_provider, provider_subscription_id);
-- A provider event is recorded once, however many times it is delivered.
create unique index subscription_events_provider_event_idx on public.subscription_events (billing_provider, provider_event_id, event_type)
  where provider_event_id is not null;

create or replace function public.subscription_events_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- The only change allowed is which shop a record belongs to: a payment matched to its shop later,
  -- or the shop being deleted.
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'business_id') = (to_jsonb(old) - 'business_id') then
    return new;
  end if;
  raise exception 'Subscription history is append-only' using errcode = '42501';
end $$;
revoke all on function public.subscription_events_append_only() from public, anon, authenticated;
create trigger subscription_events_append_only before update or delete on public.subscription_events
  for each row execute function public.subscription_events_append_only();

alter table public.subscription_events enable row level security;
revoke all on public.subscription_events from anon, authenticated;
-- Owners see their own history without admin identities, internal reasons or provider ids.
grant select (id, business_id, event_type, from_status, to_status, plan_id, amount_pence, currency, billing_provider,
  period_end, actor, occurred_at) on public.subscription_events to authenticated;
create policy "Owners read their subscription history" on public.subscription_events
  for select to authenticated using (public.owns_business(business_id));

-- Deliveries from providers that send a business id with each event (for a future Stripe integration).
create table public.billing_webhook_events (
  provider text not null check (provider in ('stripe')),
  event_id text not null check (char_length(event_id) between 1 and 255),
  event_type text not null,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);
alter table public.billing_webhook_events enable row level security;
revoke all on public.billing_webhook_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Status rules
-- ---------------------------------------------------------------------------
create or replace function public.plan_rank(p_plan public.plan_tier)
returns integer language sql immutable set search_path = '' as $$
  select case p_plan when 'complete' then 3 when 'growth' then 2 when 'starter' then 1 else 0 end;
$$;

-- The status in force right now, applying any end date that has passed.
create or replace function public.effective_subscription_status(
  p_status public.subscription_status,
  p_provider text,
  p_trial_end timestamptz,
  p_period_end timestamptz,
  p_now timestamptz
) returns public.subscription_status language sql immutable set search_path = '' as $$
  select case
    -- A trial given by a Super Admin ends on its date.
    when p_status = 'trialing' and p_provider in ('none', 'manual') and p_trial_end <= p_now then 'expired'
    -- A provider trial that ended over three days ago without the provider confirming a payment.
    when p_status = 'trialing' and p_trial_end + interval '3 days' <= p_now then 'past_due'
    -- Cancelled: access runs to the end of the paid period, then stops.
    when p_status = 'cancelled' and coalesce(p_period_end, '-infinity'::timestamptz) <= p_now then 'expired'
    -- Access a Super Admin gave until a date.
    when p_status = 'active' and p_provider = 'manual' and p_period_end <= p_now then 'expired'
    else p_status
  end::public.subscription_status;
$$;

create or replace function public.status_grants_access(p_status public.subscription_status)
returns boolean language sql immutable set search_path = '' as $$
  select p_status in ('trialing', 'active', 'cancelled');
$$;

-- Whop membership status → subscription status. Null for states that say nothing (for example drafts).
create or replace function public.whop_subscription_status(p_status text, p_cancel_at_period_end boolean)
returns public.subscription_status language sql immutable set search_path = '' as $$
  select (case lower(coalesce(p_status, ''))
    when 'active' then case when p_cancel_at_period_end then 'cancelled' else 'active' end
    when 'trialing' then case when p_cancel_at_period_end then 'cancelled' else 'trialing' end
    when 'canceling' then 'cancelled'
    when 'past_due' then 'past_due'
    when 'unresolved' then 'past_due'
    -- Whop has already ended access for these.
    when 'canceled' then 'expired'
    when 'cancelled' then 'expired'
    when 'completed' then 'expired'
    when 'expired' then 'expired'
  end)::public.subscription_status;
$$;

-- ---------------------------------------------------------------------------
-- The one place a subscription changes. Internal: called only by the functions below.
-- Returns the history event written, or 'unchanged'.
-- ---------------------------------------------------------------------------
create or replace function public.change_subscription(
  p_business_id uuid,
  p_status public.subscription_status,
  p_plan public.plan_tier,
  p_provider text,
  p_customer_id text,
  p_subscription_id text,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_trial_end timestamptz,
  p_cancel_at_period_end boolean,
  p_complimentary boolean,
  p_actor text,
  p_event_type text,
  p_reason text,
  p_provider_event_id text,
  p_occurred_at timestamptz
) returns text language plpgsql security definer set search_path = '' as $$
declare
  c public.subscriptions%rowtype;
  v_event text;
begin
  select * into c from public.subscriptions where business_id = p_business_id for update;
  if not found then
    insert into public.subscriptions (business_id) values (p_business_id) returning * into c;
  end if;

  if p_event_type is null
     and (c.status, c.plan_id, c.billing_provider, c.provider_customer_id, c.provider_subscription_id,
          c.current_period_start, c.current_period_end, c.trial_end, c.cancel_at_period_end, c.complimentary)
     is not distinct from
         (p_status, p_plan, p_provider, p_customer_id, p_subscription_id,
          p_period_start, p_period_end, p_trial_end, coalesce(p_cancel_at_period_end, false), coalesce(p_complimentary, false))
  then
    if p_actor = 'provider' then
      update public.subscriptions set provider_event_at = greatest(provider_event_at, p_occurred_at) where id = c.id;
    end if;
    return 'unchanged';
  end if;

  v_event := coalesce(p_event_type, case
    when p_status = c.status and p_plan is distinct from c.plan_id then 'plan_changed'
    when p_status = 'trialing' and c.status = 'trialing' then
      case when p_trial_end is distinct from c.trial_end then 'trial_extended' else 'updated' end
    when p_status = 'trialing' then 'trial_started'
    when p_status = 'active' and c.status = 'past_due' then 'reactivated'
    when p_status = 'active' and c.status = 'cancelled' then 'cancellation_withdrawn'
    when p_status = 'active' and c.status = 'active' then
      case when p_period_end > c.current_period_end then 'renewed' else 'updated' end
    when p_status = 'active' then 'activated'
    when p_status = c.status then 'updated'
    when p_status = 'past_due' then 'past_due'
    when p_status = 'cancelled' then 'cancellation_scheduled'
    when p_status = 'expired' then 'expired'
    else 'updated'
  end);

  update public.subscriptions set
    status = p_status,
    plan_id = p_plan,
    billing_provider = p_provider,
    provider_customer_id = p_customer_id,
    provider_subscription_id = p_subscription_id,
    current_period_start = p_period_start,
    current_period_end = p_period_end,
    trial_end = p_trial_end,
    cancel_at_period_end = coalesce(p_cancel_at_period_end, false),
    complimentary = coalesce(p_complimentary, false),
    provider_event_at = case when p_actor = 'provider' then greatest(provider_event_at, p_occurred_at) else provider_event_at end
  where id = c.id;

  insert into public.subscription_events (
    business_id, event_type, from_status, to_status, plan_id, billing_provider, provider_event_id,
    provider_subscription_id, period_end, actor, admin_user_id, reason, occurred_at
  ) values (
    p_business_id, v_event, c.status, p_status, p_plan, p_provider, p_provider_event_id, p_subscription_id,
    case when p_status = 'trialing' then p_trial_end else p_period_end end,
    p_actor, case when p_actor = 'admin' then auth.uid() end,
    nullif(trim(coalesce(p_reason, '')), ''), coalesce(p_occurred_at, now())
  ) on conflict do nothing;

  return v_event;
end $$;

-- A provider's view of a subscription, applied unless a Super Admin decision should stand:
-- complimentary access is never overwritten, and an update that would remove access only applies when the
-- access in force came from that same provider.
create or replace function public.apply_provider_state(
  p_business_id uuid,
  p_provider text,
  p_status public.subscription_status,
  p_plan public.plan_tier,
  p_customer_id text,
  p_subscription_id text,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_trial_end timestamptz,
  p_cancel_at_period_end boolean,
  p_event_id text,
  p_occurred_at timestamptz
) returns text language plpgsql security definer set search_path = '' as $$
declare
  c public.subscriptions%rowtype;
  v_current_grants boolean;
begin
  if p_status = 'onboarding' then
    raise exception 'A payment provider cannot set onboarding' using errcode = '22023';
  end if;
  select * into c from public.subscriptions where business_id = p_business_id for update;
  if found then
    v_current_grants := public.status_grants_access(
      public.effective_subscription_status(c.status, c.billing_provider, c.trial_end, c.current_period_end, now()));
    if v_current_grants and c.billing_provider <> p_provider
       and (c.complimentary or not public.status_grants_access(p_status)) then
      insert into public.subscription_events (
        business_id, event_type, from_status, to_status, plan_id, billing_provider, provider_event_id,
        provider_subscription_id, period_end, actor, reason, occurred_at
      ) values (
        p_business_id, 'provider_update_skipped', c.status, p_status, p_plan, p_provider, p_event_id, p_subscription_id,
        p_period_end, 'provider',
        case when c.complimentary then 'Complimentary access is in force' else 'Access set by a Super Admin is in force' end,
        coalesce(p_occurred_at, now())
      ) on conflict do nothing;
      return 'skipped';
    end if;
  end if;
  return public.change_subscription(
    p_business_id, p_status, p_plan, p_provider, p_customer_id, p_subscription_id, p_period_start, p_period_end,
    p_trial_end, p_cancel_at_period_end, false, 'provider', null, null, p_event_id, p_occurred_at);
end $$;

-- ---------------------------------------------------------------------------
-- Whop
-- ---------------------------------------------------------------------------

-- Payments recorded before their membership was matched to a shop follow it to that shop.
create or replace function public.attach_whop_history(p_membership_id text, p_business_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.subscription_events set business_id = p_business_id
  where billing_provider = 'whop' and provider_subscription_id = p_membership_id
    and event_type in ('payment_succeeded', 'payment_failed')
    and business_id is distinct from p_business_id;
$$;

-- The shop's subscription from its best Whop membership: one giving access first, then the biggest package.
create or replace function public.sync_whop_subscription(p_business_id uuid, p_event_id text, p_occurred_at timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare
  m record;
  c public.subscriptions%rowtype;
begin
  select w.*, public.whop_subscription_status(w.status, w.cancel_at_period_end) as mapped into m
  from public.whop_memberships w
  where w.business_id = p_business_id and public.whop_subscription_status(w.status, w.cancel_at_period_end) is not null
  order by
    case public.whop_subscription_status(w.status, w.cancel_at_period_end)
      when 'active' then 1 when 'trialing' then 2 when 'cancelled' then 3 when 'past_due' then 4 else 5 end,
    public.plan_rank(w.plan) desc,
    w.last_event_at desc
  limit 1;

  if not found then
    -- The shop's Whop membership was unlinked: Whop no longer gives it access.
    select * into c from public.subscriptions where business_id = p_business_id;
    if found and c.billing_provider = 'whop' and c.status <> 'expired' then
      return public.change_subscription(p_business_id, 'expired', c.plan_id, 'whop', null, null, null, c.current_period_end,
        null, false, false, 'provider', null, 'Whop membership unlinked', p_event_id, coalesce(p_occurred_at, now()));
    end if;
    return 'no_membership';
  end if;

  return public.apply_provider_state(
    p_business_id, 'whop', m.mapped, m.plan, m.whop_user_id, m.whop_membership_id,
    case when m.mapped = 'trialing' then m.created_at end,
    m.current_period_end,
    case when m.mapped = 'trialing' then m.current_period_end end,
    m.cancel_at_period_end, p_event_id, coalesce(p_occurred_at, now()));
end $$;

create or replace function public.link_whop_membership_by_email(p_membership_row_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
  v_membership text;
begin
  select b.id, s.whop_membership_id into v_business, v_membership
  from public.whop_memberships s
  join auth.users u on lower(u.email) = lower(s.email) and u.email_confirmed_at is not null
  join public.businesses b on b.owner_id = u.id
  where s.id = p_membership_row_id and s.business_id is null and s.email is not null
  limit 1;
  if v_business is not null then
    update public.whop_memberships set business_id = v_business, linked_by = 'email', updated_at = now()
    where id = p_membership_row_id;
    perform public.attach_whop_history(v_membership, v_business);
  end if;
  return v_business;
end $$;

-- A new shop gets its subscription row; anything its owner already paid for is matched to it.
create or replace function public.link_subscriptions_for_new_business()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_linked boolean := false;
begin
  insert into public.subscriptions (business_id) values (new.id) on conflict (business_id) do nothing;
  insert into public.subscription_events (business_id, event_type, to_status, billing_provider, actor)
  values (new.id, 'created', 'onboarding', 'none', 'system');

  for r in
    update public.whop_memberships s
      set business_id = new.id, linked_by = 'email', updated_at = now()
    from auth.users u
    where u.id = new.owner_id and u.email_confirmed_at is not null
      and s.business_id is null and s.email is not null and lower(s.email) = lower(u.email)
    returning s.whop_membership_id
  loop
    perform public.attach_whop_history(r.whop_membership_id, new.id);
    v_linked := true;
  end loop;

  if v_linked then
    perform public.sync_whop_subscription(new.id, null, now());
  end if;
  return new;
end $$;

-- Called by the Whop webhook route only (service role). Returns 'applied', 'duplicate' or 'stale'.
create or replace function public.record_whop_membership(
  p_webhook_id text,
  p_event_type text,
  p_event_at timestamptz,
  p_membership_id text,
  p_product_id text,
  p_plan public.plan_tier,
  p_status text,
  p_email text,
  p_whop_user_id text,
  p_period_end timestamptz,
  p_cancel_at_period_end boolean,
  p_manage_url text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_last timestamptz;
  v_business uuid;
begin
  insert into public.whop_webhook_events (webhook_id, event_type) values (p_webhook_id, p_event_type)
  on conflict (webhook_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  select id, last_event_at into v_id, v_last
  from public.whop_memberships where whop_membership_id = p_membership_id
  for update;

  if v_id is null then
    insert into public.whop_memberships (
      whop_membership_id, whop_product_id, plan, status, email, whop_user_id,
      current_period_end, cancel_at_period_end, manage_url, last_event_at
    ) values (
      p_membership_id, p_product_id, p_plan, p_status, lower(nullif(trim(p_email), '')), p_whop_user_id,
      p_period_end, coalesce(p_cancel_at_period_end, false), p_manage_url, p_event_at
    ) returning id into v_id;
  else
    -- Whop doesn't guarantee order: never let an older event overwrite a newer one.
    if p_event_at < v_last then
      return 'stale';
    end if;
    update public.whop_memberships set
      whop_product_id = p_product_id,
      plan = p_plan,
      status = p_status,
      email = coalesce(lower(nullif(trim(p_email), '')), email),
      whop_user_id = coalesce(p_whop_user_id, whop_user_id),
      current_period_end = coalesce(p_period_end, current_period_end),
      cancel_at_period_end = coalesce(p_cancel_at_period_end, cancel_at_period_end),
      manage_url = coalesce(p_manage_url, manage_url),
      last_event_at = p_event_at,
      updated_at = now()
    where id = v_id;
  end if;

  perform public.link_whop_membership_by_email(v_id);
  select business_id into v_business from public.whop_memberships where id = v_id;
  if v_business is not null then
    perform public.sync_whop_subscription(v_business, p_webhook_id, p_event_at);
  end if;
  return 'applied';
end $$;

-- A Whop payment succeeding or failing. Recorded in the billing history, and moves the membership out of
-- (or into) past due until Whop sends the membership itself. Returns 'applied', 'recorded' or 'duplicate'.
create or replace function public.record_whop_payment(
  p_webhook_id text,
  p_event_type text,
  p_event_at timestamptz,
  p_payment_id text,
  p_membership_id text,
  p_plan public.plan_tier,
  p_succeeded boolean,
  p_amount_pence integer,
  p_currency text,
  p_billing_reason text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  m public.whop_memberships%rowtype;
  v_new_status text;
begin
  insert into public.whop_webhook_events (webhook_id, event_type) values (p_webhook_id, p_event_type)
  on conflict (webhook_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  select * into m from public.whop_memberships where whop_membership_id = p_membership_id for update;

  insert into public.subscription_events (
    business_id, event_type, plan_id, amount_pence, currency, billing_provider, provider_event_id,
    provider_subscription_id, actor, reason, occurred_at
  ) values (
    m.business_id, case when p_succeeded then 'payment_succeeded' else 'payment_failed' end, p_plan,
    p_amount_pence, upper(nullif(trim(p_currency), '')), 'whop', p_payment_id, p_membership_id, 'provider',
    left(nullif(trim(p_billing_reason), ''), 100), p_event_at
  ) on conflict do nothing;

  -- Membership not seen yet: the payment waits and joins the shop when the membership is matched.
  if m.id is null then
    return 'recorded';
  end if;

  if p_event_at >= m.last_event_at then
    v_new_status := case
      -- A paid charge (not the £0 that starts a free trial) means the membership is paid up.
      when p_succeeded and coalesce(p_amount_pence, 0) > 0 and m.status in ('trialing', 'past_due', 'unresolved') then 'active'
      when not p_succeeded and m.status in ('active', 'trialing') then 'past_due'
    end;
    if v_new_status is not null then
      update public.whop_memberships set status = v_new_status, last_event_at = p_event_at, updated_at = now()
      where id = m.id;
    end if;
  end if;

  if m.business_id is not null then
    perform public.sync_whop_subscription(m.business_id, p_webhook_id, p_event_at);
  end if;
  return 'applied';
end $$;

-- ---------------------------------------------------------------------------
-- Any other provider (prepared for Stripe; nothing calls this until one is integrated).
-- The adapter verifies the webhook, resolves the shop and normalises the event before calling this.
-- Returns 'applied', 'unchanged', 'skipped', 'recorded', 'stale' or 'duplicate'.
-- ---------------------------------------------------------------------------
create or replace function public.apply_billing_event(
  p_provider text,
  p_event_id text,
  p_event_type text,
  p_occurred_at timestamptz,
  p_business_id uuid,
  p_status public.subscription_status,
  p_plan public.plan_tier,
  p_customer_id text,
  p_subscription_id text,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_trial_end timestamptz,
  p_cancel_at_period_end boolean,
  p_payment_id text,
  p_payment_succeeded boolean,
  p_amount_pence integer,
  p_currency text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_result text;
begin
  if p_provider is distinct from 'stripe' then
    raise exception 'Unsupported payment provider' using errcode = '22023';
  end if;
  if p_status = 'onboarding' then
    raise exception 'A payment provider cannot set onboarding' using errcode = '22023';
  end if;
  if not exists (select 1 from public.businesses where id = p_business_id) then
    raise exception 'Shop not found' using errcode = 'P0002';
  end if;

  insert into public.billing_webhook_events (provider, event_id, event_type) values (p_provider, p_event_id, p_event_type)
  on conflict do nothing;
  if not found then
    return 'duplicate';
  end if;

  if p_payment_id is not null then
    insert into public.subscription_events (
      business_id, event_type, plan_id, amount_pence, currency, billing_provider, provider_event_id,
      provider_subscription_id, actor, occurred_at
    ) values (
      p_business_id, case when p_payment_succeeded then 'payment_succeeded' else 'payment_failed' end, p_plan,
      p_amount_pence, upper(nullif(trim(p_currency), '')), p_provider, p_payment_id, p_subscription_id, 'provider', p_occurred_at
    ) on conflict do nothing;
  end if;

  if p_status is null then
    return 'recorded';
  end if;
  if exists (
    select 1 from public.subscriptions
    where business_id = p_business_id and billing_provider = p_provider and provider_event_at > p_occurred_at
  ) then
    return 'stale';
  end if;

  v_result := public.apply_provider_state(
    p_business_id, p_provider, p_status, p_plan, p_customer_id, p_subscription_id, p_period_start, p_period_end,
    p_trial_end, p_cancel_at_period_end, p_event_id, p_occurred_at);
  return case when v_result in ('unchanged', 'skipped') then v_result else 'applied' end;
end $$;

-- ---------------------------------------------------------------------------
-- What a shop can do right now. SECURITY INVOKER: through RLS an owner only ever sees their own shop.
-- ---------------------------------------------------------------------------
create or replace function public.business_access(p_business_id uuid)
returns table (
  business_id uuid,
  plan_id public.plan_tier,
  status public.subscription_status,
  stored_status public.subscription_status,
  billing_provider text,
  complimentary boolean,
  suspended boolean,
  can_use_ai boolean,
  trial_end timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean,
  trial_conversations_used integer
) language sql stable set search_path = '' as $$
  with x as (
    select
      b.id,
      b.suspended,
      s.plan_id,
      coalesce(s.status, 'onboarding'::public.subscription_status) as stored,
      public.effective_subscription_status(coalesce(s.status, 'onboarding'), coalesce(s.billing_provider, 'none'),
        s.trial_end, s.current_period_end, now()) as eff,
      coalesce(s.billing_provider, 'none') as provider,
      coalesce(s.complimentary, false) as complimentary,
      s.trial_end,
      s.current_period_start,
      s.current_period_end,
      coalesce(s.cancel_at_period_end, false) as cancel_at_period_end,
      coalesce(s.current_period_start, s.created_at) as trial_from
    from public.businesses b
    left join public.subscriptions s on s.business_id = b.id
    where b.id = p_business_id
  )
  select
    x.id, x.plan_id, x.eff, x.stored, x.provider, x.complimentary, x.suspended,
    (not x.suspended and x.plan_id is not null and public.status_grants_access(x.eff)),
    x.trial_end, x.current_period_start, x.current_period_end, x.cancel_at_period_end,
    case when x.eff = 'trialing' then
      (select count(*)::integer from public.conversations c where c.business_id = x.id and c.created_at >= x.trial_from)
    end
  from x;
$$;

-- ---------------------------------------------------------------------------
-- Records time-based changes in the history (access already follows them; see business_access).
-- ---------------------------------------------------------------------------
create or replace function public.expire_lapsed_subscriptions()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r public.subscriptions%rowtype;
  v_eff public.subscription_status;
  v_count integer := 0;
begin
  for r in
    select * from public.subscriptions
    where status in ('trialing', 'cancelled', 'active')
      and public.effective_subscription_status(status, billing_provider, trial_end, current_period_end, now()) <> status
    for update skip locked
  loop
    v_eff := public.effective_subscription_status(r.status, r.billing_provider, r.trial_end, r.current_period_end, now());
    perform public.change_subscription(
      r.business_id, v_eff, r.plan_id, r.billing_provider, r.provider_customer_id, r.provider_subscription_id,
      r.current_period_start, r.current_period_end, r.trial_end, r.cancel_at_period_end, r.complimentary,
      'system', null,
      case when r.status = 'trialing' then 'Trial ended' when r.status = 'cancelled' then 'Paid period ended' else 'Access period ended' end,
      null, now());
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- Admin API. Each function refuses non-admins before doing anything, and logs what it changed.
-- ---------------------------------------------------------------------------
create or replace function public.admin_parse_plan(p_plan text)
returns public.plan_tier language plpgsql immutable set search_path = '' as $$
begin
  if p_plan is null or trim(p_plan) = '' then
    raise exception 'Choose a package' using errcode = '22023';
  end if;
  return trim(p_plan)::public.plan_tier;
exception when invalid_text_representation then
  raise exception 'Unknown package' using errcode = '22023';
end $$;

create or replace function public.admin_require_shop(p_business_id uuid, p_reason text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_platform_admin();
  if char_length(coalesce(trim(p_reason), '')) < 5 then
    raise exception 'Write a reason of at least 5 characters' using errcode = '22023';
  end if;
  if not exists (select 1 from public.businesses where id = p_business_id) then
    raise exception 'Shop not found' using errcode = 'P0002';
  end if;
end $$;

-- Every shop's subscription and this month's usage.
create or replace function public.admin_shop_billing()
returns table (
  business_id uuid,
  plan_id public.plan_tier,
  status public.subscription_status,
  stored_status public.subscription_status,
  billing_provider text,
  complimentary boolean,
  can_use_ai boolean,
  trial_end timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean,
  updated_at timestamptz,
  conversations_month bigint
) language plpgsql stable security definer set search_path = '' as $$
declare
  v_month_start timestamptz := date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London';
begin
  perform public.assert_platform_admin();
  return query
  select
    b.id,
    s.plan_id,
    public.effective_subscription_status(coalesce(s.status, 'onboarding'), coalesce(s.billing_provider, 'none'), s.trial_end, s.current_period_end, now()),
    coalesce(s.status, 'onboarding'::public.subscription_status),
    coalesce(s.billing_provider, 'none'),
    coalesce(s.complimentary, false),
    coalesce(not b.suspended and s.plan_id is not null and public.status_grants_access(
      public.effective_subscription_status(s.status, s.billing_provider, s.trial_end, s.current_period_end, now())), false),
    s.trial_end,
    s.current_period_start,
    s.current_period_end,
    coalesce(s.cancel_at_period_end, false),
    s.updated_at,
    (select count(*) from public.conversations c where c.business_id = b.id and c.created_at >= v_month_start)
  from public.businesses b
  left join public.subscriptions s on s.business_id = b.id;
end $$;

create or replace function public.admin_subscription_history(p_business_id uuid, p_limit integer default 100)
returns table (
  id bigint,
  occurred_at timestamptz,
  event_type text,
  from_status public.subscription_status,
  to_status public.subscription_status,
  plan_id public.plan_tier,
  amount_pence integer,
  currency text,
  billing_provider text,
  period_end timestamptz,
  actor text,
  admin_email text,
  reason text
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_platform_admin();
  return query
  select e.id, e.occurred_at, e.event_type, e.from_status, e.to_status, e.plan_id, e.amount_pence, e.currency,
         e.billing_provider, e.period_end, e.actor, u.email::text, e.reason
  from public.subscription_events e
  left join auth.users u on u.id = e.admin_user_id
  where e.business_id = p_business_id
  order by e.occurred_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;

-- Paid access arranged outside a payment provider (for example an invoice), optionally until a date.
create or replace function public.admin_activate_subscription(p_business_id uuid, p_plan text, p_until timestamptz, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plan_tier;
begin
  perform public.admin_require_shop(p_business_id, p_reason);
  v_plan := public.admin_parse_plan(p_plan);
  if p_until is not null and (p_until <= now() or p_until > now() + interval '2 years') then
    raise exception 'Choose an end date within the next two years' using errcode = '22023';
  end if;
  perform public.change_subscription(p_business_id, 'active', v_plan, 'manual', null, null, now(), p_until, null,
    false, false, 'admin', 'activated', trim(p_reason), null, now());
  perform public.log_admin_action('subscription.activated', p_business_id,
    jsonb_build_object('plan', v_plan, 'until', p_until, 'reason', trim(p_reason)));
end $$;

create or replace function public.admin_grant_complimentary(p_business_id uuid, p_plan text, p_until timestamptz, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plan_tier;
begin
  perform public.admin_require_shop(p_business_id, p_reason);
  v_plan := public.admin_parse_plan(p_plan);
  if p_until is not null and (p_until <= now() or p_until > now() + interval '2 years') then
    raise exception 'Choose an end date within the next two years' using errcode = '22023';
  end if;
  perform public.change_subscription(p_business_id, 'active', v_plan, 'manual', null, null, now(), p_until, null,
    false, true, 'admin', 'complimentary_granted', trim(p_reason), null, now());
  perform public.log_admin_action('subscription.complimentary_granted', p_business_id,
    jsonb_build_object('plan', v_plan, 'until', p_until, 'reason', trim(p_reason)));
end $$;

-- Start a trial, or move the end date of the current one.
create or replace function public.admin_set_trial(p_business_id uuid, p_plan text, p_trial_end timestamptz, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plan_tier;
  c public.subscriptions%rowtype;
  v_extending boolean;
begin
  perform public.admin_require_shop(p_business_id, p_reason);
  v_plan := public.admin_parse_plan(p_plan);
  if p_trial_end is null or p_trial_end <= now() or p_trial_end > now() + interval '90 days' then
    raise exception 'Choose a trial end date within the next 90 days' using errcode = '22023';
  end if;
  select * into c from public.subscriptions where business_id = p_business_id for update;
  v_extending := found and public.effective_subscription_status(c.status, c.billing_provider, c.trial_end, c.current_period_end, now()) = 'trialing';
  perform public.change_subscription(p_business_id, 'trialing', v_plan, 'manual', null, null,
    case when v_extending then coalesce(c.current_period_start, now()) else now() end,
    null, p_trial_end, false, false, 'admin',
    case when v_extending then 'trial_extended' else 'trial_started' end, trim(p_reason), null, now());
  perform public.log_admin_action(case when v_extending then 'subscription.trial_extended' else 'subscription.trial_started' end,
    p_business_id, jsonb_build_object('plan', v_plan, 'trial_end', p_trial_end, 'reason', trim(p_reason)));
end $$;

-- End a shop's access now. A provider subscription that is still paid for will switch it back on at its next
-- update, so cancel it with the provider too.
create or replace function public.admin_revoke_subscription(p_business_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.subscriptions%rowtype;
begin
  perform public.admin_require_shop(p_business_id, p_reason);
  select * into c from public.subscriptions where business_id = p_business_id for update;
  if not found or c.status = 'onboarding' then
    raise exception 'This shop has no subscription to end' using errcode = '22023';
  end if;
  perform public.change_subscription(p_business_id, 'expired', c.plan_id,
    case when c.billing_provider = 'none' then 'manual' else c.billing_provider end,
    c.provider_customer_id, c.provider_subscription_id, c.current_period_start, c.current_period_end, null,
    false, false, 'admin', 'access_revoked', trim(p_reason), null, now());
  perform public.log_admin_action('subscription.revoked', p_business_id,
    jsonb_build_object('plan', c.plan_id, 'previous_status', c.status, 'reason', trim(p_reason)));
end $$;

-- Pausing a shop now also shows in its subscription history.
create or replace function public.admin_set_shop_suspended(p_business_id uuid, p_suspended boolean, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_status public.subscription_status;
  v_plan public.plan_tier;
begin
  perform public.assert_platform_admin();
  if p_suspended and char_length(coalesce(trim(p_reason), '')) < 5 then
    raise exception 'A reason is required to pause a shop' using errcode = '22023';
  end if;
  update public.businesses
    set suspended = p_suspended, suspended_at = case when p_suspended then now() else null end
    where id = p_business_id;
  if not found then
    raise exception 'Shop not found' using errcode = 'P0002';
  end if;
  select status, plan_id into v_status, v_plan from public.subscriptions where business_id = p_business_id;
  insert into public.subscription_events (business_id, event_type, from_status, to_status, plan_id, actor, admin_user_id, reason)
  values (p_business_id, case when p_suspended then 'suspended' else 'unsuspended' end, v_status, v_status, v_plan,
    'admin', auth.uid(), nullif(trim(coalesce(p_reason, '')), ''));
  perform public.log_admin_action(
    case when p_suspended then 'shop.paused' else 'shop.reactivated' end,
    p_business_id,
    jsonb_build_object('reason', nullif(trim(p_reason), ''))
  );
end $$;

create or replace function public.admin_list_whop_memberships(p_limit integer default 200)
returns table (
  id uuid, email text, plan public.plan_tier, status text, business_id uuid, business_name text, business_slug text,
  linked_by text, current_period_end timestamptz, cancel_at_period_end boolean, whop_membership_id text,
  created_at timestamptz, updated_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_platform_admin();
  return query
  select s.id, s.email, s.plan, s.status, s.business_id, b.business_name, b.slug, s.linked_by,
         s.current_period_end, s.cancel_at_period_end, s.whop_membership_id, s.created_at, s.updated_at
  from public.whop_memberships s
  left join public.businesses b on b.id = s.business_id
  order by (s.business_id is null) desc, s.updated_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 500);
end $$;

-- Link a Whop payment to a shop by hand (or unlink it with p_business_id null).
create or replace function public.admin_link_whop_membership(p_membership_row_id uuid, p_business_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old uuid;
  v_email text;
  v_plan public.plan_tier;
  v_membership text;
begin
  perform public.assert_platform_admin();
  if char_length(coalesce(trim(p_reason), '')) < 5 then
    raise exception 'A reason is required to link a payment' using errcode = '22023';
  end if;
  select business_id, email, plan, whop_membership_id into v_old, v_email, v_plan, v_membership
  from public.whop_memberships where id = p_membership_row_id for update;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if p_business_id is not null and not exists (select 1 from public.businesses where id = p_business_id) then
    raise exception 'Shop not found' using errcode = 'P0002';
  end if;
  update public.whop_memberships
    set business_id = p_business_id,
        linked_by = case when p_business_id is null then null else 'admin' end,
        updated_at = now()
    where id = p_membership_row_id;
  perform public.attach_whop_history(v_membership, p_business_id);
  if v_old is not null and v_old is distinct from p_business_id then
    perform public.sync_whop_subscription(v_old, null, now());
  end if;
  if p_business_id is not null then
    perform public.sync_whop_subscription(p_business_id, null, now());
  end if;
  perform public.log_admin_action(
    case when p_business_id is null then 'subscription.unlinked' else 'subscription.linked' end,
    coalesce(p_business_id, v_old),
    jsonb_build_object('email', v_email, 'plan', v_plan, 'reason', trim(p_reason), 'membership_row_id', p_membership_row_id)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Super Admin support view of a shop's dashboard: read-only, only while a logged, time-limited support
-- grant is open (admin_open_support_access), and visible to the owner.
-- ---------------------------------------------------------------------------
grant execute on function public.has_support_access(uuid) to authenticated;

create policy "Support reads the shop" on public.businesses
  for select to authenticated using (public.has_support_access(id));
create policy "Support reads AI settings" on public.ai_settings
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads services" on public.services
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads staff" on public.staff
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads FAQs" on public.faqs
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads conversations" on public.conversations
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads messages" on public.messages
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads handovers" on public.handover_requests
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads the subscription" on public.subscriptions
  for select to authenticated using (public.has_support_access(business_id));
create policy "Support reads subscription history" on public.subscription_events
  for select to authenticated using (public.has_support_access(business_id));

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  -- Internal: only other functions (and the service role) call these.
  foreach f in array array[
    'change_subscription(uuid, public.subscription_status, public.plan_tier, text, text, text, timestamptz, timestamptz, timestamptz, boolean, boolean, text, text, text, text, timestamptz)',
    'apply_provider_state(uuid, text, public.subscription_status, public.plan_tier, text, text, timestamptz, timestamptz, timestamptz, boolean, text, timestamptz)',
    'attach_whop_history(text, uuid)',
    'sync_whop_subscription(uuid, text, timestamptz)',
    'link_whop_membership_by_email(uuid)',
    'link_subscriptions_for_new_business()',
    'admin_require_shop(uuid, text)',
    'admin_parse_plan(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;

  -- Payment providers only, through the server's verified webhook routes.
  foreach f in array array[
    'record_whop_membership(text, text, timestamptz, text, text, public.plan_tier, text, text, text, timestamptz, boolean, text)',
    'record_whop_payment(text, text, timestamptz, text, text, public.plan_tier, boolean, integer, text, text)',
    'apply_billing_event(text, text, text, timestamptz, uuid, public.subscription_status, public.plan_tier, text, text, timestamptz, timestamptz, timestamptz, boolean, text, boolean, integer, text)',
    'expire_lapsed_subscriptions()'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;

  -- Signed-in users. Admin functions refuse anyone who isn't a Super Admin.
  foreach f in array array[
    'business_access(uuid)',
    'admin_shop_billing()',
    'admin_subscription_history(uuid, integer)',
    'admin_activate_subscription(uuid, text, timestamptz, text)',
    'admin_grant_complimentary(uuid, text, timestamptz, text)',
    'admin_set_trial(uuid, text, timestamptz, text)',
    'admin_revoke_subscription(uuid, text)',
    'admin_set_shop_suspended(uuid, boolean, text)',
    'admin_list_whop_memberships(integer)',
    'admin_link_whop_membership(uuid, uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  execute 'grant execute on function public.business_access(uuid) to service_role';
end $$;

-- ---------------------------------------------------------------------------
-- Existing shops
-- ---------------------------------------------------------------------------
insert into public.subscriptions (business_id) select id from public.businesses on conflict (business_id) do nothing;
insert into public.subscription_events (business_id, event_type, to_status, billing_provider, actor, reason)
select id, 'created', 'onboarding', 'none', 'system', 'Subscriptions introduced' from public.businesses;

-- A package a Super Admin set by hand before this change becomes complimentary access.
select public.change_subscription(id, 'active', plan_override, 'manual', null, null, coalesce(plan_override_at, now()), null,
  null, false, true, 'system', 'complimentary_granted', 'Package set by a Super Admin before subscriptions were introduced', null, now())
from public.businesses where plan_override is not null;

select public.sync_whop_subscription(business_id, null, now())
from (select distinct business_id from public.whop_memberships where business_id is not null) linked;

alter table public.businesses drop column plan_override, drop column plan_override_at;

-- Hourly: record trials and cancelled periods that have ended. Skipped where pg_cron isn't available.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('zagency-expire-subscriptions', '17 * * * *', 'select public.expire_lapsed_subscriptions()');
  end if;
exception when others then
  raise notice 'pg_cron schedule not created: %', sqlerrm;
end $$;
