-- Packages (Starter / Growth / Complete) and Whop billing.
--
-- How a shop gets its package
-- * Whop sends a signed webhook to /api/webhooks/whop when a membership starts, renews, lapses or is
--   cancelled. The server verifies the signature and calls record_whop_membership() with the service
--   role. Nobody else can call it.
-- * A membership is matched to a shop by email, and only when the shop owner's Zagency email is
--   confirmed. Payments that can't be matched wait in Super Admin → Payments for an admin to link.
-- * A Super Admin can also set a package by hand (for example a free trial or a test shop). That is
--   logged in the audit log with a reason.
-- * The package in force is business_plan(): a manual package wins, otherwise the highest package
--   with an active, trialing or past-due Whop membership. No package means the receptionist is not
--   live for the public.

create type public.plan_tier as enum ('starter', 'growth', 'complete');

-- Set by admins only. Owners keep the column-level write grants from the platform_admin migration,
-- which don't include these columns.
alter table public.businesses
  add column plan_override public.plan_tier,
  add column plan_override_at timestamptz;

-- ---------------------------------------------------------------------------
-- Whop memberships
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  whop_membership_id text not null unique,
  whop_product_id text not null,
  plan public.plan_tier not null,
  status text not null,
  email text,
  whop_user_id text,
  business_id uuid references public.businesses (id) on delete set null,
  linked_by text check (linked_by in ('email', 'admin')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  manage_url text,
  last_event_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_business_idx on public.subscriptions (business_id);
create index subscriptions_email_idx on public.subscriptions (lower(email));
alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;

-- Owners can see their own shop's package details, never Whop ids or other shops' payments.
grant select (id, business_id, plan, status, current_period_end, cancel_at_period_end, manage_url, created_at, updated_at)
  on public.subscriptions to authenticated;
create policy "Owners read their shop's subscriptions" on public.subscriptions
  for select to authenticated using (public.owns_business(business_id));

-- Whop retries deliveries with the same id, so each one is applied once.
create table public.whop_webhook_events (
  webhook_id text primary key,
  event_type text not null,
  received_at timestamptz not null default now()
);
alter table public.whop_webhook_events enable row level security;
revoke all on public.whop_webhook_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- The package in force for a shop. SECURITY INVOKER: owners only see their own shop through RLS.
-- ---------------------------------------------------------------------------
create or replace function public.business_plan(p_business_id uuid)
returns table (plan public.plan_tier, source text)
language sql stable set search_path = '' as $$
  select
    coalesce(b.plan_override, s.plan),
    case when b.plan_override is not null then 'manual' when s.plan is not null then 'whop' end
  from public.businesses b
  left join lateral (
    select x.plan from public.subscriptions x
    where x.business_id = b.id and x.status in ('active', 'trialing', 'past_due')
    order by case x.plan when 'complete' then 3 when 'growth' then 2 else 1 end desc
    limit 1
  ) s on true
  where b.id = p_business_id;
$$;
revoke all on function public.business_plan(uuid) from public, anon;
grant execute on function public.business_plan(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Matching payments to shops by confirmed email
-- ---------------------------------------------------------------------------
create or replace function public.link_subscription_by_email(p_subscription_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select b.id into v_business
  from public.subscriptions s
  join auth.users u on lower(u.email) = lower(s.email) and u.email_confirmed_at is not null
  join public.businesses b on b.owner_id = u.id
  where s.id = p_subscription_id and s.business_id is null and s.email is not null
  limit 1;
  if v_business is not null then
    update public.subscriptions set business_id = v_business, linked_by = 'email', updated_at = now()
    where id = p_subscription_id;
  end if;
  return v_business;
end $$;
revoke all on function public.link_subscription_by_email(uuid) from public, anon, authenticated;

-- Someone paid first and created their shop afterwards.
create or replace function public.link_subscriptions_for_new_business()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions s
    set business_id = new.id, linked_by = 'email', updated_at = now()
  from auth.users u
  where u.id = new.owner_id and u.email_confirmed_at is not null
    and s.business_id is null and s.email is not null and lower(s.email) = lower(u.email);
  return new;
end $$;
revoke all on function public.link_subscriptions_for_new_business() from public, anon, authenticated;
create trigger businesses_link_subscriptions after insert on public.businesses
  for each row execute function public.link_subscriptions_for_new_business();

-- ---------------------------------------------------------------------------
-- Called by the webhook route only (service role). Returns 'applied', 'duplicate' or 'stale'.
-- ---------------------------------------------------------------------------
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
begin
  insert into public.whop_webhook_events (webhook_id, event_type) values (p_webhook_id, p_event_type)
  on conflict (webhook_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  select id, last_event_at into v_id, v_last
  from public.subscriptions where whop_membership_id = p_membership_id
  for update;

  if v_id is null then
    insert into public.subscriptions (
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
    update public.subscriptions set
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

  perform public.link_subscription_by_email(v_id);
  return 'applied';
end $$;
revoke all on function public.record_whop_membership(text, text, timestamptz, text, text, public.plan_tier, text, text, text, timestamptz, boolean, text)
  from public, anon, authenticated;
grant execute on function public.record_whop_membership(text, text, timestamptz, text, text, public.plan_tier, text, text, text, timestamptz, boolean, text)
  to service_role;

-- ---------------------------------------------------------------------------
-- Admin API. Each function refuses non-admins before doing anything.
-- ---------------------------------------------------------------------------

-- Package, source and this month's usage for every shop.
create or replace function public.admin_shop_billing()
returns table (business_id uuid, plan public.plan_tier, source text, subscription_status text, conversations_month bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_month_start timestamptz := date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London';
begin
  perform public.assert_platform_admin();
  return query
  select
    b.id,
    coalesce(b.plan_override, s.plan),
    case when b.plan_override is not null then 'manual' when s.plan is not null then 'whop' end,
    latest.status,
    (select count(*) from public.conversations c where c.business_id = b.id and c.created_at >= v_month_start)
  from public.businesses b
  left join lateral (
    select x.plan from public.subscriptions x
    where x.business_id = b.id and x.status in ('active', 'trialing', 'past_due')
    order by case x.plan when 'complete' then 3 when 'growth' then 2 else 1 end desc
    limit 1
  ) s on true
  left join lateral (
    select x.status from public.subscriptions x where x.business_id = b.id order by x.updated_at desc limit 1
  ) latest on true;
end $$;

create or replace function public.admin_set_shop_plan(p_business_id uuid, p_plan text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plan_tier := nullif(trim(coalesce(p_plan, '')), '')::public.plan_tier;
begin
  perform public.assert_platform_admin();
  if char_length(coalesce(trim(p_reason), '')) < 5 then
    raise exception 'A reason is required to change a package' using errcode = '22023';
  end if;
  update public.businesses
    set plan_override = v_plan, plan_override_at = case when v_plan is null then null else now() end
    where id = p_business_id;
  if not found then
    raise exception 'Shop not found' using errcode = 'P0002';
  end if;
  perform public.log_admin_action(
    case when v_plan is null then 'shop.plan_cleared' else 'shop.plan_set' end,
    p_business_id,
    jsonb_build_object('plan', v_plan, 'reason', trim(p_reason))
  );
end $$;

create or replace function public.admin_list_subscriptions(p_limit integer default 200)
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
  from public.subscriptions s
  left join public.businesses b on b.id = s.business_id
  order by (s.business_id is null) desc, s.updated_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 500);
end $$;

-- Link a payment to a shop by hand (or unlink it with p_business_id null).
create or replace function public.admin_link_subscription(p_subscription_id uuid, p_business_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old uuid;
  v_email text;
  v_plan public.plan_tier;
begin
  perform public.assert_platform_admin();
  if char_length(coalesce(trim(p_reason), '')) < 5 then
    raise exception 'A reason is required to link a payment' using errcode = '22023';
  end if;
  select business_id, email, plan into v_old, v_email, v_plan from public.subscriptions where id = p_subscription_id for update;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if p_business_id is not null and not exists (select 1 from public.businesses where id = p_business_id) then
    raise exception 'Shop not found' using errcode = 'P0002';
  end if;
  update public.subscriptions
    set business_id = p_business_id,
        linked_by = case when p_business_id is null then null else 'admin' end,
        updated_at = now()
    where id = p_subscription_id;
  perform public.log_admin_action(
    case when p_business_id is null then 'subscription.unlinked' else 'subscription.linked' end,
    coalesce(p_business_id, v_old),
    jsonb_build_object('email', v_email, 'plan', v_plan, 'reason', trim(p_reason), 'subscription_id', p_subscription_id)
  );
end $$;

revoke all on function public.admin_shop_billing() from public, anon;
revoke all on function public.admin_set_shop_plan(uuid, text, text) from public, anon;
revoke all on function public.admin_list_subscriptions(integer) from public, anon;
revoke all on function public.admin_link_subscription(uuid, uuid, text) from public, anon;
grant execute on function public.admin_shop_billing() to authenticated;
grant execute on function public.admin_set_shop_plan(uuid, text, text) to authenticated;
grant execute on function public.admin_list_subscriptions(integer) to authenticated;
grant execute on function public.admin_link_subscription(uuid, uuid, text) to authenticated;
