-- Security tests for the database: tenant isolation, the Super Admin role, the audit log and
-- locked conversations. Run with `npm run test:db` (needs a local Postgres; see README).
\set ON_ERROR_STOP on
\set QUIET on

create schema test;
grant usage on schema test to public;

-- Fails the run if the statement succeeds.
create function test.refused(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok    refused: %', label;
    return;
  end;
  raise exception 'FAIL  allowed: %', label;
end $$;

create function test.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL  %', label; end if;
  raise notice 'ok    %', label;
end $$;
grant execute on all functions in schema test to public;

create function test.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
$$;
grant execute on function test.as_user(uuid) to public;

-- ---------------------------------------------------------------- fixtures
insert into auth.users values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@example.com'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@example.com'),
  ('adadadad-0000-4000-8000-000000000003', 'admin@example.com');
insert into public.platform_admins (user_id) values ('adadadad-0000-4000-8000-000000000003');

set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
insert into public.businesses (owner_id, slug, business_name) values ('aaaaaaaa-0000-4000-8000-000000000001', 'shop-a', 'Shop A');
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
insert into public.businesses (owner_id, slug, business_name) values ('bbbbbbbb-0000-4000-8000-000000000002', 'shop-b', 'Shop B');
reset role;

-- conversations are created by the server (service role)
set role service_role;
insert into public.conversations (id, business_id, customer_name, last_message_preview)
select 'cccccccc-0000-4000-8000-00000000000b', id, 'Customer of B', 'Private question' from public.businesses where slug = 'shop-b';
insert into public.messages (conversation_id, business_id, sender, message)
select 'cccccccc-0000-4000-8000-00000000000b', id, 'customer', 'My number is 07700 900111' from public.businesses where slug = 'shop-b';
select test.refused(
  $$insert into public.messages (conversation_id, business_id, sender, message)
    select 'cccccccc-0000-4000-8000-00000000000b', id, 'customer', 'x' from public.businesses where slug = 'shop-a'$$,
  'a message cannot be attached to another shop''s conversation');
reset role;

select test.check((select owner_email from public.businesses where slug = 'shop-a') = 'owner-a@example.com', 'owner email filled in automatically');

-- ---------------------------------------------------------------- barbershop owner A
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select count(*) from public.businesses) = 1, 'owner A sees only their own shop');
select test.check((select count(*) from public.conversations) = 0, 'owner A cannot see shop B''s conversations');
select test.check((select count(*) from public.messages) = 0, 'owner A cannot see shop B''s messages');
update public.businesses set business_name = 'Shop A Barbers' where slug = 'shop-a';
select test.check((select business_name from public.businesses) = 'Shop A Barbers', 'owner A can edit their shop details');
select test.refused($$update public.businesses set suspended = false$$, 'owner cannot change suspension');
select test.refused($$update public.businesses set owner_id = 'bbbbbbbb-0000-4000-8000-000000000002'$$, 'owner cannot change ownership');
select test.refused($$insert into public.businesses (owner_id, slug, business_name, suspended) values ('aaaaaaaa-0000-4000-8000-000000000001', 'sneaky', 'x', false)$$, 'owner cannot set suspension on insert');
select test.check(public.is_platform_admin() = false, 'owner is not an admin');
select test.refused($$select * from public.platform_admins$$, 'owner cannot read the admin list');
select test.refused($$insert into public.platform_admins values ('aaaaaaaa-0000-4000-8000-000000000001')$$, 'owner cannot make themselves admin');
select test.refused($$select * from public.admin_list_shops()$$, 'owner cannot list all shops');
select test.refused($$select public.admin_set_shop_suspended((select id from public.businesses limit 1), true, 'testing pause')$$, 'owner cannot pause shops');
select test.refused($$select public.admin_open_support_access('cccccccc-0000-4000-8000-00000000000b', 'I would like to look')$$, 'owner cannot open support access');
select test.refused($$select * from public.admin_conversation_messages('cccccccc-0000-4000-8000-00000000000b')$$, 'owner cannot read another shop''s messages through the admin API');
select test.refused($$select * from public.admin_audit_entries()$$, 'owner cannot read the audit log through the API');
select test.refused($$select * from public.admin_audit_log$$, 'owner cannot read the audit log table');
select test.refused($$select * from public.support_access_grants$$, 'owner cannot read support grants');
select test.refused($$select public.log_admin_action('fake', null, '{}')$$, 'owner cannot write to the audit log');
select test.refused($$select public.check_rate_limit('x', 1, 60)$$, 'owner cannot call the rate limiter');
select test.refused($$insert into public.conversations (business_id) select id from public.businesses$$, 'owner cannot create conversations directly');
reset role;

-- ---------------------------------------------------------------- anonymous visitor
set role anon;
select test.as_user(null);
select test.refused($$select * from public.businesses$$, 'anonymous visitor cannot read shops');
select test.refused($$select * from public.messages$$, 'anonymous visitor cannot read messages');
select test.refused($$select * from public.admin_list_shops()$$, 'anonymous visitor cannot use the admin API');
reset role;

-- ---------------------------------------------------------------- Super Admin
set role authenticated;
select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.check(public.is_platform_admin(), 'admin is recognised');
select test.check((select count(*) from public.admin_list_shops()) = 2, 'admin sees every shop');
select test.check((select count(*) from public.conversations) = 0, 'admin cannot read conversations directly');
select test.refused($$select public.admin_set_shop_suspended((select id from public.admin_list_shops() where slug = 'shop-b'), true, '')$$, 'pausing without a reason is refused');
select public.admin_set_shop_suspended((select id from public.admin_list_shops() where slug = 'shop-b'), true, 'Testing the pause flow');
select test.check((select suspended from public.admin_list_shops() where slug = 'shop-b'), 'admin can pause a shop');
select test.refused($$select * from public.admin_list_conversations((select id from public.admin_list_shops() where slug = 'shop-b'))$$, 'conversations are locked by default');
select test.refused($$select public.admin_open_support_access((select id from public.admin_list_shops() where slug = 'shop-b'), 'short')$$, 'support access needs a real reason');
select public.admin_open_support_access((select id from public.admin_list_shops() where slug = 'shop-b'), 'Owner asked us to check a reply');
select test.check((select count(*) from public.admin_list_conversations((select id from public.admin_list_shops() where slug = 'shop-b'))) = 1, 'support access unlocks that shop''s conversations');
select test.check((select count(*) from public.admin_conversation_messages('cccccccc-0000-4000-8000-00000000000b')) = 1, 'admin can read a transcript with access');
select test.refused($$select * from public.admin_list_conversations((select id from public.admin_list_shops() where slug = 'shop-a'))$$, 'access to one shop does not unlock another');
select test.check(
  (select array_agg(action order by id) from public.admin_audit_entries()) = array['shop.paused', 'conversations.access_opened', 'conversation.viewed'],
  'pause, access and transcript view are all in the audit log');
select test.check((select admin_email from public.admin_audit_entries() limit 1) = 'admin@example.com', 'audit entries record who did it');
reset role;

-- ---------------------------------------------------------------- expiry and append-only log
update public.support_access_grants set expires_at = now() - interval '1 minute';
set role authenticated;
select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.refused($$select * from public.admin_list_conversations((select id from public.admin_list_shops() where slug = 'shop-b'))$$, 'support access expires');
reset role;
select test.refused($$update public.admin_audit_log set action = 'edited'$$, 'audit log cannot be edited, even by the database owner');
select test.refused($$delete from public.admin_audit_log$$, 'audit log cannot be deleted from');
select test.refused($$truncate public.admin_audit_log$$, 'audit log cannot be truncated');

-- ---------------------------------------------------------------- transparency for owners
set role authenticated;
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select test.check((select reason from public.my_support_access_log() limit 1) = 'Owner asked us to check a reply', 'shop B sees when support opened their conversations, and why');
select test.check((select count(*) from public.businesses where suspended) = 1, 'shop B can see it is paused');
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select count(*) from public.my_support_access_log()) = 0, 'shop A sees nothing about shop B');
reset role;

-- ---------------------------------------------------------------- demo requests
set role service_role;
insert into public.demo_requests (name, shop_name, email, package) values ('Sam', 'Test Shop', 'sam@example.com', 'complete');
reset role;
set role anon;
select test.as_user(null);
select test.refused($$select * from public.demo_requests$$, 'anonymous visitor cannot read demo requests');
select test.refused($$insert into public.demo_requests (name, shop_name, email) values ('x', 'y', 'z@example.com')$$, 'anonymous visitor cannot write demo requests directly');
reset role;
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.refused($$select * from public.demo_requests$$, 'barbershop owner cannot read demo requests');
select test.refused($$select * from public.admin_list_demo_requests()$$, 'barbershop owner cannot list demo requests through the API');
select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.check((select count(*) from public.admin_list_demo_requests()) = 1, 'admin can list demo requests');
select public.admin_set_demo_request_status((select id from public.admin_list_demo_requests() limit 1), 'contacted');
select test.check((select status::text from public.admin_list_demo_requests() limit 1) = 'contacted', 'admin can update a demo request');
reset role;

-- ---------------------------------------------------------------- subscriptions and access
-- Shops: A pays through Whop, B through a future provider (apply_billing_event), C is managed by hand.
insert into auth.users (id, email, email_confirmed_at) values ('cdcdcdcd-0000-4000-8000-000000000004', 'unconfirmed@example.com', null);
set role authenticated;
select test.as_user('adadadad-0000-4000-8000-000000000003');
select public.admin_set_shop_suspended((select id from public.admin_list_shops() where slug = 'shop-b'), false, '');
select test.as_user('cdcdcdcd-0000-4000-8000-000000000004');
insert into public.businesses (owner_id, slug, business_name) values ('cdcdcdcd-0000-4000-8000-000000000004', 'shop-c', 'Shop C');

-- 1. new customer registration
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
create temp table ids as select slug, id from public.businesses;
reset role;
insert into ids select slug, id from public.businesses where slug in ('shop-b', 'shop-c');
grant select on ids to public;
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select status::text from public.business_access((select id from ids where slug = 'shop-a'))) = 'onboarding', 'a new shop starts in onboarding');
select test.check((select not can_use_ai from public.business_access((select id from ids where slug = 'shop-a'))), 'an onboarding shop cannot use the AI');
select test.check((select count(*) from public.subscriptions) = 1, 'owner sees their own subscription');
select test.check((select event_type from public.subscription_events order by id limit 1) = 'created', 'owner sees their subscription history');

-- an owner cannot change their own subscription in any way
select test.refused($$update public.subscriptions set status = 'active', plan_id = 'complete'$$, 'owner cannot activate their own subscription');
select test.refused($$insert into public.subscriptions (business_id, plan_id, status) values ((select id from ids where slug = 'shop-a'), 'complete', 'active')$$, 'owner cannot create a subscription');
select test.refused($$delete from public.subscriptions$$, 'owner cannot delete their subscription');
select test.refused($$insert into public.subscription_events (business_id, event_type, actor) values ((select id from ids where slug = 'shop-a'), 'activated', 'system')$$, 'owner cannot write subscription history');
select test.refused($$select provider_customer_id, provider_subscription_id from public.subscriptions$$, 'owner cannot read provider ids');
select test.refused($$select reason, admin_user_id from public.subscription_events$$, 'owner cannot read admin reasons or identities');
select test.refused($$select public.record_whop_membership('msg_fake', 'membership.activated', now(), 'mem_fake', 'prod_x', 'complete', 'active', 'owner-a@example.com', null, null, false, null)$$, 'owner cannot fake a Whop membership event');
select test.refused($$select public.record_whop_payment('msg_fake', 'payment.succeeded', now(), 'pay_fake', 'mem_fake', 'complete', true, 19900, 'gbp', null)$$, 'owner cannot fake a Whop payment');
select test.refused($$select public.apply_billing_event('stripe', 'evt_fake', 'invoice.paid', now(), (select id from ids where slug = 'shop-a'), 'active', 'complete', null, null, null, null, null, false, null, null, null, null)$$, 'owner cannot fake a payment provider event');
select test.refused($$select public.change_subscription((select id from ids where slug = 'shop-a'), 'active', 'complete', 'manual', null, null, null, null, null, false, false, 'system', null, null, null, now())$$, 'owner cannot call the internal subscription change');
select test.refused($$select public.apply_provider_state((select id from ids where slug = 'shop-a'), 'whop', 'active', 'complete', null, null, null, null, null, false, null, now())$$, 'owner cannot call the provider update');
select test.refused($$select public.expire_lapsed_subscriptions()$$, 'owner cannot run the expiry job');
select test.refused($$select public.admin_activate_subscription((select id from ids where slug = 'shop-a'), 'complete', null, 'free upgrade')$$, 'owner cannot activate through the admin API');
select test.refused($$select public.admin_grant_complimentary((select id from ids where slug = 'shop-a'), 'complete', null, 'free upgrade')$$, 'owner cannot grant themselves complimentary access');
select test.refused($$select public.admin_set_trial((select id from ids where slug = 'shop-a'), 'complete', now() + interval '30 days', 'free trial')$$, 'owner cannot start their own trial');
select test.refused($$select public.admin_revoke_subscription((select id from ids where slug = 'shop-b'), 'sabotage attempt')$$, 'owner cannot end another shop''s subscription');
select test.refused($$select * from public.admin_shop_billing()$$, 'owner cannot list every shop''s subscription');
select test.refused($$select * from public.admin_subscription_history((select id from ids where slug = 'shop-b'))$$, 'owner cannot read another shop''s history through the admin API');
select test.refused($$select * from public.admin_list_whop_memberships()$$, 'owner cannot list payments');
select test.refused($$select * from public.whop_webhook_events$$, 'owner cannot read webhook deliveries');
select test.refused($$select * from public.billing_webhook_events$$, 'owner cannot read provider deliveries');
reset role;
set role anon;
select test.as_user(null);
select test.refused($$select * from public.subscriptions$$, 'anonymous visitor cannot read subscriptions');
select test.refused($$select * from public.subscription_events$$, 'anonymous visitor cannot read billing history');
select test.refused($$select * from public.business_access((select id from ids where slug = 'shop-a'))$$, 'anonymous visitor cannot look up access');
select test.refused($$select public.record_whop_membership('msg_fake', 'membership.activated', now(), 'mem_fake', 'prod_x', 'complete', 'active', 'x@example.com', null, null, false, null)$$, 'anonymous visitor cannot fake a Whop event');
reset role;

-- 2. paid subscription through Whop (shop A)
set role service_role;
select test.check(public.record_whop_membership('msg_1', 'membership.activated', '2026-12-01 10:00+00', 'mem_a', 'prod_starter', 'starter', 'active', ' Owner-A@Example.com ', 'user_a', '2027-01-01 10:00+00', false, null) = 'applied', 'a Whop event is applied');
select test.check(public.record_whop_membership('msg_1', 'membership.activated', '2026-12-01 10:00+00', 'mem_a', 'prod_starter', 'starter', 'active', 'owner-a@example.com', 'user_a', null, false, null) = 'duplicate', 'a repeated delivery is ignored');
select test.check((select business_id from public.whop_memberships where whop_membership_id = 'mem_a') = (select id from ids where slug = 'shop-a'), 'payment is matched to the shop by its confirmed email, ignoring case');
select public.record_whop_membership('msg_c', 'membership.activated', '2026-12-01 10:00+00', 'mem_c', 'prod_growth', 'growth', 'active', 'unconfirmed@example.com', 'user_c', null, false, null);
select test.check((select business_id from public.whop_memberships where whop_membership_id = 'mem_c') is null, 'payment is never matched to an unconfirmed email');
select public.record_whop_membership('msg_z', 'membership.activated', '2026-12-01 10:00+00', 'mem_z', 'prod_starter', 'starter', 'active', 'late@example.com', 'user_z', null, false, null);
select test.check(public.record_whop_payment('msg_zp', 'payment.succeeded', '2026-12-01 10:00+00', 'pay_z', 'mem_z', 'starter', true, 9900, 'gbp', 'subscription_create') = 'applied', 'a payment for an unmatched membership is kept');
select test.check((select count(*) from public.whop_memberships where business_id is null) = 2, 'unmatched payments are kept for an admin');
select test.check(public.record_whop_payment('msg_p1', 'payment.succeeded', '2026-12-01 10:01+00', 'pay_1', 'mem_a', 'starter', true, 9900, 'gbp', 'subscription_create') = 'applied', 'a Whop payment is recorded');
reset role;

set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select status::text || '/' || plan_id::text || '/' || billing_provider from public.business_access((select id from ids where slug = 'shop-a'))) = 'active/starter/whop', 'owner A is active on Starter through Whop');
select test.check((select can_use_ai from public.business_access((select id from ids where slug = 'shop-a'))), 'a paid shop can use the AI');
select test.check((select amount_pence = 9900 and currency = 'GBP' from public.subscription_events where event_type = 'payment_succeeded'), 'owner A sees the payment in their billing history');
select test.check((select count(*) from public.whop_memberships) = 1, 'owner A sees only their own Whop membership');
select test.refused($$select email, whop_membership_id from public.whop_memberships$$, 'owner cannot read Whop ids or emails');

-- 7. cross-business restrictions
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select test.check((select count(*) from public.business_access((select id from ids where slug = 'shop-a'))) = 0, 'owner B cannot look up shop A''s access');
select test.check((select count(*) from public.subscriptions) = 1, 'owner B sees only their own subscription');
select test.check(not exists (select 1 from public.subscription_events where business_id = (select id from ids where slug = 'shop-a')), 'owner B cannot read shop A''s billing history');
select test.check((select count(*) from public.whop_memberships) = 0, 'owner B cannot see owner A''s payment');
select test.check(not public.has_support_access((select id from ids where slug = 'shop-a')), 'an owner has no support access to other shops');
reset role;

-- failed payment, recovery, cancellation, expiry (shop A)
set role service_role;
select test.check(public.record_whop_membership('msg_0', 'membership.activated', '2026-11-30 10:00+00', 'mem_a', 'prod_complete', 'complete', 'active', 'owner-a@example.com', 'user_a', null, false, null) = 'stale', 'an older event cannot overwrite a newer one');
select test.check((select plan::text from public.whop_memberships where whop_membership_id = 'mem_a') = 'starter', 'the newer event still stands');
select public.record_whop_payment('msg_p2', 'payment.failed', '2026-12-02 10:00+00', 'pay_2', 'mem_a', 'starter', false, 9900, 'gbp', 'subscription_cycle');
select test.check((select status::text from public.business_access((select id from ids where slug = 'shop-a'))) = 'past_due', 'a failed payment makes the subscription past due');
select test.check((select not can_use_ai from public.business_access((select id from ids where slug = 'shop-a'))), 'a past-due shop cannot use the AI');
select public.record_whop_payment('msg_p3', 'payment.succeeded', '2026-12-02 12:00+00', 'pay_2', 'mem_a', 'starter', true, 9900, 'gbp', 'subscription_cycle');
select test.check((select status::text from public.business_access((select id from ids where slug = 'shop-a'))) = 'active', 'a successful retry makes it active again');
select test.check((select event_type from public.subscription_events where business_id = (select id from ids where slug = 'shop-a') and to_status is not null order by id desc limit 1) = 'reactivated', 'the recovery is in the history');
select public.record_whop_membership('msg_4', 'membership.cancel_at_period_end_changed', '2026-12-03 10:00+00', 'mem_a', 'prod_starter', 'starter', 'active', null, null, now() + interval '10 days', true, null);
select test.check((select status::text from public.business_access((select id from ids where slug = 'shop-a'))) = 'cancelled', '5. cancelling sets the subscription to cancelled');
select test.check((select can_use_ai from public.business_access((select id from ids where slug = 'shop-a'))), 'a cancelled shop keeps access until the end of its paid period');
update public.subscriptions set current_period_end = now() - interval '1 minute' where business_id = (select id from ids where slug = 'shop-a');
select test.check((select status::text from public.business_access((select id from ids where slug = 'shop-a'))) = 'expired', 'a cancelled shop becomes expired when its period ends');
select test.check((select not can_use_ai from public.business_access((select id from ids where slug = 'shop-a'))), '4. an expired shop cannot use the AI');
select test.check(public.expire_lapsed_subscriptions() >= 1, 'the expiry job records ended periods');
select test.check((select status::text from public.subscriptions where business_id = (select id from ids where slug = 'shop-a')) = 'expired', 'the stored status is now expired');
select test.check((select reason from public.subscription_events where business_id = (select id from ids where slug = 'shop-a') order by id desc limit 1) = 'Paid period ended', 'the expiry is in the history');
reset role;
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select count(*) from public.subscription_events where event_type in ('payment_succeeded', 'payment_failed')) = 3, 'an expired shop keeps its billing history');
select test.check((select count(*) from public.subscriptions) = 1, 'an expired shop can still see its subscription');
reset role;

-- a future provider through apply_billing_event (shop B)
set role service_role;
select test.check(public.apply_billing_event('stripe', 'evt_1', 'customer.subscription.created', now(), (select id from ids where slug = 'shop-b'), 'trialing', 'growth', 'cus_1', 'sub_1', now() - interval '1 day', now() + interval '13 days', now() + interval '13 days', false, null, null, null, null) = 'applied', 'a provider trial is applied');
select test.check(public.apply_billing_event('stripe', 'evt_1', 'customer.subscription.created', now(), (select id from ids where slug = 'shop-b'), 'trialing', 'growth', 'cus_1', 'sub_1', null, null, null, false, null, null, null, null) = 'duplicate', 'a repeated provider delivery is ignored');
select test.check((select status::text || '/' || can_use_ai::text from public.business_access((select id from ids where slug = 'shop-b'))) = 'trialing/true', '3. a trialing shop can use the AI');
select test.check((select trial_conversations_used from public.business_access((select id from ids where slug = 'shop-b'))) = 1, 'trial usage counts conversations since the trial began');
select test.check(public.apply_billing_event('stripe', 'evt_2', 'invoice.paid', now(), (select id from ids where slug = 'shop-b'), 'active', 'growth', 'cus_1', 'sub_1', now(), now() + interval '30 days', null, false, 'in_1', true, 14900, 'gbp') = 'applied', 'a successful payment activates the subscription');
select test.check((select status::text from public.business_access((select id from ids where slug = 'shop-b'))) = 'active', 'shop B is active');
select test.check(public.apply_billing_event('stripe', 'evt_3', 'invoice.paid', now() + interval '1 second', (select id from ids where slug = 'shop-b'), 'active', 'growth', 'cus_1', 'sub_1', now() + interval '30 days', now() + interval '60 days', null, false, 'in_2', true, 14900, 'gbp') = 'applied', 'a renewal is applied');
select test.check((select event_type from public.subscription_events where business_id = (select id from ids where slug = 'shop-b') and to_status is not null order by id desc limit 1) = 'renewed', 'the renewal is in the history');
select test.check(public.apply_billing_event('stripe', 'evt_0', 'invoice.payment_failed', now() - interval '1 hour', (select id from ids where slug = 'shop-b'), 'past_due', 'growth', 'cus_1', 'sub_1', null, null, null, false, null, null, null, null) = 'stale', 'an older provider event cannot undo a newer one');
select public.apply_billing_event('stripe', 'evt_4', 'invoice.payment_failed', now() + interval '2 seconds', (select id from ids where slug = 'shop-b'), 'past_due', 'growth', 'cus_1', 'sub_1', now() + interval '30 days', now() + interval '60 days', null, false, 'in_3', false, 14900, 'gbp');
select test.check((select status::text || '/' || can_use_ai::text from public.business_access((select id from ids where slug = 'shop-b'))) = 'past_due/false', 'a failed provider payment blocks the AI');
select public.apply_billing_event('stripe', 'evt_5', 'invoice.paid', now() + interval '3 seconds', (select id from ids where slug = 'shop-b'), 'active', 'growth', 'cus_1', 'sub_1', now() + interval '30 days', now() + interval '60 days', null, false, 'in_3', true, 14900, 'gbp');
select test.check((select status::text from public.business_access((select id from ids where slug = 'shop-b'))) = 'active', 'paying after a failure restores access');
select public.apply_billing_event('stripe', 'evt_6', 'customer.subscription.updated', now() + interval '4 seconds', (select id from ids where slug = 'shop-b'), 'cancelled', 'growth', 'cus_1', 'sub_1', now() + interval '30 days', now() + interval '60 days', null, true, null, null, null, null);
select test.check((select status::text || '/' || can_use_ai::text from public.business_access((select id from ids where slug = 'shop-b'))) = 'cancelled/true', 'a provider cancellation keeps access until the period ends');
select public.apply_billing_event('stripe', 'evt_7', 'customer.subscription.deleted', now() + interval '5 seconds', (select id from ids where slug = 'shop-b'), 'expired', 'growth', 'cus_1', 'sub_1', null, null, null, false, null, null, null, null);
select test.check((select status::text || '/' || can_use_ai::text from public.business_access((select id from ids where slug = 'shop-b'))) = 'expired/false', 'a provider expiry ends access');
select test.refused($$select public.apply_billing_event('paypal', 'x_1', 'paid', now(), (select id from ids where slug = 'shop-b'), 'active', 'complete', null, null, null, null, null, false, null, null, null, null)$$, 'an unsupported provider is refused');
select test.refused($$select public.apply_billing_event('stripe', 'evt_9', 'x', now(), (select id from ids where slug = 'shop-b'), 'onboarding', null, null, null, null, null, null, false, null, null, null, null)$$, 'a provider cannot put a shop back into onboarding');
select test.refused($$update public.subscription_events set amount_pence = 0$$, 'billing history cannot be edited, even by the server');
select test.refused($$delete from public.subscription_events$$, 'billing history cannot be deleted');
reset role;

-- 6. Super Admin management (shop C, then B)
set role authenticated;
select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.refused($$select public.admin_set_trial((select id from ids where slug = 'shop-c'), 'growth', now() + interval '14 days', '')$$, 'starting a trial needs a reason');
select test.refused($$select public.admin_set_trial((select id from ids where slug = 'shop-c'), 'growth', now() + interval '120 days', 'Long trial please')$$, 'a trial cannot run past 90 days');
select test.refused($$select public.admin_set_trial((select id from ids where slug = 'shop-c'), 'platinum', now() + interval '14 days', 'Unknown package')$$, 'an unknown package is refused');
select public.admin_set_trial((select id from ids where slug = 'shop-c'), 'growth', now() + interval '14 days', 'Trial for a launch partner');
select test.check((select status::text || '/' || can_use_ai::text from public.admin_shop_billing() where business_id = (select id from ids where slug = 'shop-c')) = 'trialing/true', 'admin can start a trial');
select public.admin_set_trial((select id from ids where slug = 'shop-c'), 'growth', now() + interval '30 days', 'Extended after their call');
select test.check((select event_type from public.admin_subscription_history((select id from ids where slug = 'shop-c')) limit 1) = 'trial_extended', 'admin can extend a trial');
select test.check((select array_agg(action order by id desc) from (select id, action from public.admin_audit_entries() limit 2) a) = array['subscription.trial_extended', 'subscription.trial_started'], 'trial changes are in the audit log');
select test.check((select admin_email = 'admin@example.com' and reason = 'Extended after their call' from public.admin_subscription_history((select id from ids where slug = 'shop-c')) limit 1), 'the history records who changed it and why');
reset role;
update public.subscriptions set trial_end = now() - interval '1 minute', current_period_start = now() - interval '31 days' where business_id = (select id from ids where slug = 'shop-c');
set role authenticated;
select test.as_user('cdcdcdcd-0000-4000-8000-000000000004');
select test.check((select status::text || '/' || can_use_ai::text from public.business_access((select id from ids where slug = 'shop-c'))) = 'expired/false', 'a trial ends on its date');
select test.as_user('adadadad-0000-4000-8000-000000000003');
select public.admin_activate_subscription((select id from ids where slug = 'shop-c'), 'complete', null, 'Paid by bank transfer');
select test.check((select status::text || '/' || plan_id::text || '/' || billing_provider from public.admin_shop_billing() where business_id = (select id from ids where slug = 'shop-c')) = 'active/complete/manual', 'admin can activate a subscription by hand');
select test.check((select action from public.admin_audit_entries() limit 1) = 'subscription.activated', 'manual activation is logged');
select test.refused($$select public.admin_activate_subscription((select id from ids where slug = 'shop-c'), 'complete', now() - interval '1 day', 'Backdated')$$, 'an activation cannot end in the past');
select public.admin_revoke_subscription((select id from ids where slug = 'shop-c'), 'Testing finished');
select test.check((select status::text || '/' || can_use_ai::text from public.admin_shop_billing() where business_id = (select id from ids where slug = 'shop-c')) = 'expired/false', 'admin can end a subscription');
select test.check((select action from public.admin_audit_entries() limit 1) = 'subscription.revoked', 'ending a subscription is logged');
select public.admin_link_whop_membership((select id from public.admin_list_whop_memberships() where email = 'unconfirmed@example.com'), (select id from ids where slug = 'shop-c'), 'Owner confirmed it by email');
select test.check((select status::text || '/' || plan_id::text || '/' || billing_provider from public.admin_shop_billing() where business_id = (select id from ids where slug = 'shop-c')) = 'active/growth/whop', 'linking a paid Whop membership gives the shop access');
select test.check((select action from public.admin_audit_entries() limit 1) = 'subscription.linked', 'linking a payment is logged');

select public.admin_grant_complimentary((select id from ids where slug = 'shop-b'), 'complete', null, 'Launch partner, free for a year');
select test.check((select status::text || '/' || complimentary::text from public.admin_shop_billing() where business_id = (select id from ids where slug = 'shop-b')) = 'active/true', 'admin can grant complimentary access');
reset role;
set role service_role;
select test.check(public.apply_billing_event('stripe', 'evt_8', 'customer.subscription.deleted', now() + interval '6 seconds', (select id from ids where slug = 'shop-b'), 'expired', 'growth', 'cus_1', 'sub_1', null, null, null, false, null, null, null, null) = 'skipped', 'a provider event cannot remove complimentary access');
reset role;
set role authenticated;
select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.check((select can_use_ai from public.admin_shop_billing() where business_id = (select id from ids where slug = 'shop-b')), 'complimentary access stands');
select public.admin_set_shop_suspended((select id from ids where slug = 'shop-b'), true, 'Checking a complaint');
select test.check((select not can_use_ai from public.admin_shop_billing() where business_id = (select id from ids where slug = 'shop-b')), 'a suspended shop cannot use the AI, whatever its subscription');
select test.check(exists (select 1 from public.admin_subscription_history((select id from ids where slug = 'shop-b')) where event_type = 'suspended' and admin_email = 'admin@example.com'), 'suspension is in the subscription history');
select public.admin_set_shop_suspended((select id from ids where slug = 'shop-b'), false, '');
select test.check((select can_use_ai from public.admin_shop_billing() where business_id = (select id from ids where slug = 'shop-b')), 'unsuspending restores access');

-- support view of a shop's dashboard: read-only, only with an open, logged grant
select test.check((select count(*) from public.businesses where id = (select id from ids where slug = 'shop-b')) = 0, 'admin cannot read a shop''s dashboard data without support access');
select public.admin_open_support_access((select id from ids where slug = 'shop-b'), 'Owner asked us to check their setup');
select test.check((select count(*) from public.businesses where id = (select id from ids where slug = 'shop-b')) = 1, 'support access shows the shop''s dashboard data');
select test.check((select count(*) from public.conversations where business_id = (select id from ids where slug = 'shop-b')) = 1, 'support access shows the shop''s conversations');
select test.check((select status::text from public.business_access((select id from ids where slug = 'shop-b'))) = 'active', 'support access shows the shop''s subscription');
update public.businesses set business_name = 'Changed by support' where id = (select id from ids where slug = 'shop-b');
select test.check((select business_name from public.businesses where id = (select id from ids where slug = 'shop-b')) = 'Shop B', 'support view is read-only');
select test.check((select count(*) from public.businesses where id = (select id from ids where slug = 'shop-a')) = 0, 'support access to one shop does not open another');
reset role;

-- paying before creating the shop
insert into auth.users (id, email) values ('dededede-0000-4000-8000-000000000005', 'late@example.com');
set role authenticated;
select test.as_user('dededede-0000-4000-8000-000000000005');
insert into public.businesses (owner_id, slug, business_name) values ('dededede-0000-4000-8000-000000000005', 'shop-late', 'Late Shop');
select test.check((select status::text || '/' || plan_id::text from public.business_access((select id from public.businesses limit 1))) = 'active/starter', 'paying before creating the shop still unlocks it');
select test.check((select count(*) from public.subscription_events where event_type = 'payment_succeeded') = 1, 'a payment made before the shop existed joins its billing history');
reset role;


-- refunds and disputes (shop A's payment pay_1)
set role service_role;
select test.check(public.record_whop_adjustment('msg_r1', 'refund.created', now(), 'refund', 're_1', 'pending', 'pay_1', null, 9900, 'gbp') = 'applied', 'a refund is matched to the shop through its payment');
select test.check(public.record_whop_adjustment('msg_r1', 'refund.created', now(), 'refund', 're_1', 'pending', 'pay_1', null, 9900, 'gbp') = 'duplicate', 'a repeated refund delivery is ignored');
select public.record_whop_adjustment('msg_r2', 'refund.updated', now(), 'refund', 're_1', 'succeeded', 'pay_1', null, 9900, 'gbp');
select public.record_whop_adjustment('msg_d1', 'dispute.created', now(), 'dispute', 'dp_1', 'needs_response', 'pay_2', null, 9900, 'gbp');
reset role;
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select count(*) from public.subscription_events where event_type = 'refunded') = 2, 'owner sees each refund update in their billing history');
select test.check((select count(*) from public.subscription_events where event_type = 'disputed') = 1, 'owner sees disputes in their billing history');
select test.refused($$select public.record_whop_adjustment('x', 'refund.created', now(), 'refund', 're_x', 'succeeded', 'pay_1', null, 9900, 'gbp')$$, 'owner cannot fake a refund');
reset role;


-- WhatsApp
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.refused($$update public.businesses set whatsapp_phone_number_id = '123456789' where slug = 'shop-a'$$, 'owner cannot link a WhatsApp number themselves');
select test.refused($$select public.admin_set_whatsapp_number((select id from ids where slug = 'shop-a'), '123456789', 'my own number')$$, 'owner cannot use the admin WhatsApp function');
select test.refused($$select * from public.whatsapp_inbound$$, 'owner cannot read WhatsApp deliveries');
select test.refused($$select public.admin_whatsapp_number((select id from ids where slug = 'shop-a'))$$, 'owner cannot use the admin WhatsApp lookup');
select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.refused($$select public.admin_set_whatsapp_number((select id from ids where slug = 'shop-a'), 'abc', 'Testing it')$$, 'a WhatsApp phone number ID must be digits');
select public.admin_set_whatsapp_number((select id from ids where slug = 'shop-a'), '1284366514770205', 'Meta test number');
select test.refused($$select public.admin_set_whatsapp_number((select id from ids where slug = 'shop-b'), '1284366514770205', 'Same number again')$$, 'one WhatsApp number can only belong to one shop');
select test.check((select action from public.admin_audit_entries() limit 1) = 'shop.whatsapp_linked', 'linking a WhatsApp number is logged');
select test.check(public.admin_whatsapp_number((select id from ids where slug = 'shop-a')) = '1284366514770205', 'admin sees the linked WhatsApp number');
reset role;


-- Phone
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.refused($$update public.businesses set voice_phone_number = '+17372508034' where slug = 'shop-a'$$, 'owner cannot link a phone number themselves');
select test.refused($$select public.admin_set_voice_number((select id from ids where slug = 'shop-a'), '+17372508034', 'my number')$$, 'owner cannot use the admin phone function');
select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.refused($$select public.admin_set_voice_number((select id from ids where slug = 'shop-a'), '07700 900123', 'Testing it')$$, 'a phone number must be in international format');
select public.admin_set_voice_number((select id from ids where slug = 'shop-a'), '+1 (737) 250-8034', 'Twilio trial number');
select test.check(public.admin_voice_number((select id from ids where slug = 'shop-a')) = '+17372508034', 'the number is stored in E.164 form');
select test.refused($$select public.admin_set_voice_number((select id from ids where slug = 'shop-b'), '+17372508034', 'Same number again')$$, 'one phone number can only belong to one shop');
select test.check((select action from public.admin_audit_entries() limit 1) = 'shop.phone_linked', 'linking a phone number is logged');
reset role;

-- Country
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
update public.businesses set country = 'SA' where slug = 'shop-a';
select test.check((select country from public.businesses where slug = 'shop-a') = 'SA', 'owner can set their shop to Saudi Arabia');
select test.refused($$update public.businesses set country = 'XX' where slug = 'shop-a'$$, 'only supported countries are accepted');
update public.businesses set country = 'GB' where slug = 'shop-a';
reset role;

-- Takings
select id as shop_a_id from public.businesses where slug = 'shop-a' \gset
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
insert into public.till_devices (business_id, name, token_hash)
  select id, 'Front desk', repeat('a', 64) from public.businesses where slug = 'shop-a';
select test.check((select count(*) from public.till_devices) = 1, 'owner sees their own till');
select test.refused($$select token_hash from public.till_devices$$, 'owner cannot read the till token hash');
select test.refused($$insert into public.payments (business_id, service_name, amount, method)
  select id, 'Fade', 50, 'cash' from public.businesses where slug = 'shop-a'$$, 'owner cannot write payments directly');
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select test.check((select count(*) from public.till_devices) = 0, 'another owner cannot see the till');
select test.refused(format($$insert into public.till_devices (business_id, name, token_hash) values (%L, 'Sneaky', repeat('b', 64))$$, :'shop_a_id'), 'owner cannot add a till to another shop');
reset role;

set role service_role;
insert into public.payments (id, business_id, staff_name, service_name, amount, method)
  select 'eeeeeeee-0000-4000-8000-00000000000a', id, 'Ahmed', 'Skin fade', 60, 'cash' from public.businesses where slug = 'shop-a';
reset role;

set role authenticated;
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select test.check((select count(*) from public.payments) = 0, 'another owner cannot see payments');
select test.refused($$select public.void_payment('eeeeeeee-0000-4000-8000-00000000000a', 'not mine')$$, 'another owner cannot void a payment');
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select count(*) from public.payments) = 1, 'owner sees their payments');
select test.refused($$update public.payments set amount = 1$$, 'owner cannot change a payment');
select test.refused($$delete from public.payments$$, 'owner cannot delete a payment');
select test.refused($$select public.void_payment('eeeeeeee-0000-4000-8000-00000000000a', 'x')$$, 'voiding needs a reason');
select public.void_payment('eeeeeeee-0000-4000-8000-00000000000a', 'Wrong service');
select test.check((select voided_by from public.payments) = 'owner', 'owner can void with a reason, and it stays on record');
select test.refused($$select public.void_payment('eeeeeeee-0000-4000-8000-00000000000a', 'again')$$, 'a payment is voided once');
reset role;

-- Feedback
set role service_role;
insert into public.feedback (business_id, staff_name, rating, comment)
  select id, 'Ahmed', 2, 'Waited too long' from public.businesses where slug = 'shop-a';
reset role;
set role authenticated;
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select test.check((select count(*) from public.feedback) = 0, 'another owner cannot see feedback');
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select count(*) from public.feedback) = 1, 'owner sees their feedback');
select test.refused($$update public.feedback set rating = 5$$, 'owner cannot change a rating');
select test.refused($$delete from public.feedback$$, 'owner cannot delete feedback');
update public.feedback set read_at = now();
select test.check((select read_at is not null from public.feedback), 'owner can mark feedback read');
select test.refused($$insert into public.feedback (business_id, rating) select id, 5 from public.businesses where slug = 'shop-a'$$, 'owner cannot post feedback for themselves');
update public.businesses set review_url = 'https://g.page/r/example/review' where slug = 'shop-a';
select test.refused($$update public.businesses set review_url = 'javascript:alert(1)' where slug = 'shop-a'$$, 'review link must be https');
select test.refused($$update public.feedback set voice_transcript = 'made up'$$, 'owner cannot write a voice note''s text');
select test.refused($$update public.feedback set voice_path = 'x'$$, 'owner cannot point feedback at another file');
reset role;
set role service_role;
select test.refused($$update public.feedback set voice_path = '../other-shop/secret.webm', voice_seconds = 5$$, 'voice note paths must be shop/feedback ids');
select test.refused($$update public.feedback set voice_path = 'aaaaaaaa-0000-4000-8000-000000000001/bbbbbbbb-0000-4000-8000-000000000002.webm', voice_seconds = 61$$, 'voice notes are a minute at most');
set role service_role;
select test.refused($$insert into public.services (business_id, service_name, icon) select id, 'Fade', 'rocket' from public.businesses limit 1$$, 'services only take known pictures');
select test.refused($$insert into public.services (business_id, service_name, name_i18n) select id, 'Fade', '{"fr": "x"}' from public.businesses limit 1$$, 'service names only in the till languages');
insert into public.services (business_id, service_name, icon, name_i18n) select id, 'Fade', 'fade', '{"ar": "تدريج"}' from public.businesses limit 1;
select test.check((select count(*) from public.services where icon = 'fade' and name_i18n ->> 'ar' = 'تدريج') = 1, 'a known picture and an Arabic name are fine');
reset role;

-- Storage usage on the Super Admin page
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.refused($$select * from public.admin_storage_usage()$$, 'owner cannot read platform storage usage');
select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.check((select database_bytes > 0 from public.admin_storage_usage()), 'admin sees database size');
reset role;

-- ZATCA
set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
insert into public.zatca_profiles (business_id, legal_name, vat_number, cr_number, street, building, district, city, postal_code)
  select id, 'Shop A Barbers', '399999999900003', '1010010000', 'King Fahd Road', '1234', 'Olaya', 'Riyadh', '12211' from ids where slug = 'shop-a';
select test.check((select count(*) from public.zatca_profiles) = 1, 'owner can save their ZATCA details');
select test.refused($$insert into public.zatca_profiles (business_id, legal_name, vat_number, cr_number, street, building, district, city, postal_code) select id, 'X', '399999999900003', '1010010000', 'Street', '1234', 'Olaya', 'Riyadh', '12211' from ids where slug = 'shop-b'$$, 'owner cannot save ZATCA details for another shop');
select test.refused($$update public.zatca_profiles set vat_number = '123'$$, 'VAT numbers are 15 digits starting and ending with 3');
select test.refused($$select * from public.zatca_units$$, 'owner cannot read the shop''s signing key');
select test.refused($$insert into public.zatca_documents (business_id, kind, env, counter, uuid, number, hash, previous_hash, xml, qr, total, vat, issued_at) select id, 'invoice', 'sandbox', 1, gen_random_uuid(), 'x', 'h', 'p', '<x/>', 'q', 1, 0.13, now() from ids where slug = 'shop-a'$$, 'owner cannot write receipts');
select test.refused($$select public.zatca_take_lease((select id from ids where slug = 'shop-a'), 60)$$, 'owner cannot take the invoice lease');
select test.refused($$select * from public.zatca_status((select id from ids where slug = 'shop-b'))$$, 'owner cannot read another shop''s ZATCA status');
select test.check((select count(*) from public.zatca_status((select id from ids where slug = 'shop-a'))) = 0, 'not connected yet');
reset role;
set role service_role;
insert into public.zatca_units (business_id, env, private_key_sealed, csid_token, csid_secret_sealed, last_hash)
  select id, 'sandbox', 'k', 't', 's', 'h' from public.businesses where slug = 'shop-a';
select test.check(public.zatca_take_lease((select id from public.businesses where slug = 'shop-a'), 60), 'first worker gets the lease');
select test.check(not public.zatca_take_lease((select id from public.businesses where slug = 'shop-a'), 60), 'a second worker waits');
select public.zatca_release_lease((select id from public.businesses where slug = 'shop-a'));
select test.check(public.zatca_take_lease((select id from public.businesses where slug = 'shop-a'), 60), 'lease is free again after release');
reset role;

\echo 'All database security tests passed.'
