-- Whop refunds and disputes go into the billing history. They don't change access by themselves:
-- if Whop ends the membership because of one, its membership event does that.

alter table public.subscription_events drop constraint subscription_events_event_type_check;
alter table public.subscription_events add constraint subscription_events_event_type_check check (event_type in (
  'created', 'trial_started', 'trial_extended', 'activated', 'reactivated', 'renewed', 'plan_changed', 'past_due',
  'cancellation_scheduled', 'cancellation_withdrawn', 'expired', 'updated', 'payment_succeeded', 'payment_failed',
  'complimentary_granted', 'access_revoked', 'suspended', 'unsuspended', 'provider_update_skipped',
  'refunded', 'disputed'
));

-- Payments, refunds and disputes recorded before their membership was matched follow it to the shop.
create or replace function public.attach_whop_history(p_membership_id text, p_business_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.subscription_events set business_id = p_business_id
  where billing_provider = 'whop' and provider_subscription_id = p_membership_id
    and event_type in ('payment_succeeded', 'payment_failed', 'refunded', 'disputed')
    and business_id is distinct from p_business_id;
$$;

-- Called by the Whop webhook route only (service role). Returns 'applied', 'recorded' or 'duplicate'.
create or replace function public.record_whop_adjustment(
  p_webhook_id text,
  p_event_type text,
  p_event_at timestamptz,
  p_kind text,
  p_object_id text,
  p_status text,
  p_payment_id text,
  p_membership_id text,
  p_amount_pence integer,
  p_currency text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
  v_membership text := p_membership_id;
  v_plan public.plan_tier;
begin
  if p_kind not in ('refund', 'dispute') then
    raise exception 'Unknown adjustment' using errcode = '22023';
  end if;
  insert into public.whop_webhook_events (webhook_id, event_type) values (p_webhook_id, p_event_type)
  on conflict (webhook_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  -- Find the shop through the original payment, or the membership.
  if p_payment_id is not null then
    select e.business_id, coalesce(v_membership, e.provider_subscription_id), e.plan_id into v_business, v_membership, v_plan
    from public.subscription_events e
    where e.billing_provider = 'whop' and e.provider_event_id = p_payment_id
      and e.event_type in ('payment_succeeded', 'payment_failed')
    order by e.id desc limit 1;
  end if;
  if v_business is null and v_membership is not null then
    select w.business_id, coalesce(v_plan, w.plan) into v_business, v_plan
    from public.whop_memberships w where w.whop_membership_id = v_membership;
  end if;

  insert into public.subscription_events (
    business_id, event_type, plan_id, amount_pence, currency, billing_provider, provider_event_id,
    provider_subscription_id, actor, reason, occurred_at
  ) values (
    v_business, case p_kind when 'refund' then 'refunded' else 'disputed' end, v_plan, p_amount_pence,
    upper(nullif(trim(p_currency), '')), 'whop', left(p_object_id || ':' || coalesce(nullif(trim(p_status), ''), 'new'), 255),
    v_membership, 'provider', left(nullif(trim(p_status), ''), 100), p_event_at
  ) on conflict do nothing;

  return case when v_business is null then 'recorded' else 'applied' end;
end $$;

revoke all on function public.record_whop_adjustment(text, text, timestamptz, text, text, text, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.record_whop_adjustment(text, text, timestamptz, text, text, text, text, text, integer, text) to service_role;
