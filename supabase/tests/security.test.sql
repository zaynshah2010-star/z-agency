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

-- ---------------------------------------------------------------- packages and Whop billing
insert into auth.users (id, email, email_confirmed_at) values ('cdcdcdcd-0000-4000-8000-000000000004', 'unconfirmed@example.com', null);
set role authenticated;
select test.as_user('cdcdcdcd-0000-4000-8000-000000000004');
insert into public.businesses (owner_id, slug, business_name) values ('cdcdcdcd-0000-4000-8000-000000000004', 'shop-c', 'Shop C');
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select plan from public.business_plan((select id from public.businesses limit 1))) is null, 'a new shop has no package');
select test.refused($$update public.businesses set plan_override = 'complete'$$, 'owner cannot give themselves a package');
select test.refused($$insert into public.businesses (owner_id, slug, business_name, plan_override) values ('aaaaaaaa-0000-4000-8000-000000000001', 'sneaky2', 'x', 'complete')$$, 'owner cannot set a package on insert');
select test.refused($$insert into public.subscriptions (whop_membership_id, whop_product_id, plan, status, last_event_at) values ('mem_x', 'prod_x', 'complete', 'active', now())$$, 'owner cannot create a payment record');
select test.refused($$select public.record_whop_membership('msg_fake', 'membership.activated', now(), 'mem_fake', 'prod_x', 'complete', 'active', 'owner-a@example.com', null, null, false, null)$$, 'owner cannot fake a Whop event');
select test.refused($$select * from public.admin_list_subscriptions()$$, 'owner cannot list payments');
select test.refused($$select * from public.admin_shop_billing()$$, 'owner cannot list every shop''s package');
select test.refused($$select public.admin_set_shop_plan((select id from public.businesses limit 1), 'complete', 'free upgrade')$$, 'owner cannot set a package through the API');
select test.refused($$select * from public.whop_webhook_events$$, 'owner cannot read webhook deliveries');
reset role;
set role anon;
select test.as_user(null);
select test.refused($$select * from public.subscriptions$$, 'anonymous visitor cannot read payments');
select test.refused($$select public.record_whop_membership('msg_fake', 'membership.activated', now(), 'mem_fake', 'prod_x', 'complete', 'active', 'x@example.com', null, null, false, null)$$, 'anonymous visitor cannot fake a Whop event');
select test.refused($$select * from public.business_plan('00000000-0000-4000-8000-000000000000')$$, 'anonymous visitor cannot look up packages');
reset role;

set role service_role;
select test.check(public.record_whop_membership('msg_1', 'membership.activated', '2026-12-01 10:00+00', 'mem_a', 'prod_starter', 'starter', 'active', ' Owner-A@Example.com ', 'user_a', '2027-01-01 10:00+00', false, null) = 'applied', 'a Whop event is applied');
select test.check(public.record_whop_membership('msg_1', 'membership.activated', '2026-12-01 10:00+00', 'mem_a', 'prod_starter', 'starter', 'active', 'owner-a@example.com', 'user_a', null, false, null) = 'duplicate', 'a repeated delivery is ignored');
select test.check((select business_id from public.subscriptions where whop_membership_id = 'mem_a') = (select id from public.businesses where slug = 'shop-a'), 'payment is matched to the shop by its confirmed email, ignoring case');
select public.record_whop_membership('msg_c', 'membership.activated', '2026-12-01 10:00+00', 'mem_c', 'prod_growth', 'growth', 'active', 'unconfirmed@example.com', 'user_c', null, false, null);
select test.check((select business_id from public.subscriptions where whop_membership_id = 'mem_c') is null, 'payment is never matched to an unconfirmed email');
select public.record_whop_membership('msg_z', 'membership.activated', '2026-12-01 10:00+00', 'mem_z', 'prod_starter', 'starter', 'active', 'late@example.com', 'user_z', null, false, null);
select test.check((select count(*) from public.subscriptions where business_id is null) = 2, 'unmatched payments are kept for an admin');
reset role;

set role authenticated;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.check((select plan::text from public.business_plan((select id from public.businesses limit 1))) = 'starter', 'owner A has Starter after paying');
select test.check((select source from public.business_plan((select id from public.businesses limit 1))) = 'whop', 'owner A''s package comes from Whop');
select test.check((select count(*) from public.subscriptions) = 1, 'owner A sees only their own payment');
select test.refused($$select email, whop_membership_id from public.subscriptions$$, 'owner cannot read Whop ids or emails');
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select test.check((select count(*) from public.subscriptions) = 0, 'owner B cannot see owner A''s payment');
select test.check((select count(*) from public.business_plan((select id from public.businesses where slug = 'shop-a' limit 1))) = 0, 'owner B cannot look up shop A''s package');
reset role;

set role service_role;
select test.check(public.record_whop_membership('msg_0', 'membership.activated', '2026-11-30 10:00+00', 'mem_a', 'prod_complete', 'complete', 'active', 'owner-a@example.com', 'user_a', null, false, null) = 'stale', 'an older event cannot overwrite a newer one');
select test.check((select plan::text from public.subscriptions where whop_membership_id = 'mem_a') = 'starter', 'the newer event still stands');
select public.record_whop_membership('msg_2', 'membership.updated', '2026-12-02 10:00+00', 'mem_a', 'prod_starter', 'starter', 'past_due', null, null, null, null, null);
select test.check((select plan::text from public.business_plan((select id from public.businesses where slug = 'shop-a'))) = 'starter', 'a failed renewal keeps the package while Whop retries the card');
select test.check((select email from public.subscriptions where whop_membership_id = 'mem_a') = 'owner-a@example.com', 'a missing email in a later event keeps the one on file');
select public.record_whop_membership('msg_3', 'membership.deactivated', '2026-12-03 10:00+00', 'mem_a', 'prod_starter', 'starter', 'canceled', 'owner-a@example.com', 'user_a', null, false, null);
select test.check((select plan from public.business_plan((select id from public.businesses where slug = 'shop-a'))) is null, 'a cancelled membership removes the package');
reset role;

insert into auth.users (id, email) values ('dededede-0000-4000-8000-000000000005', 'late@example.com');
set role authenticated;
select test.as_user('dededede-0000-4000-8000-000000000005');
insert into public.businesses (owner_id, slug, business_name) values ('dededede-0000-4000-8000-000000000005', 'shop-late', 'Late Shop');
select test.check((select plan::text from public.business_plan((select id from public.businesses limit 1))) = 'starter', 'paying before creating the shop still unlocks it');

select test.as_user('adadadad-0000-4000-8000-000000000003');
select test.refused($$select public.admin_set_shop_plan((select id from public.admin_list_shops() where slug = 'shop-b'), 'growth', '')$$, 'changing a package needs a reason');
select public.admin_set_shop_plan((select id from public.admin_list_shops() where slug = 'shop-b'), 'growth', 'Free month for a launch partner');
select test.check((select b.plan::text from public.admin_shop_billing() b join public.admin_list_shops() s on s.id = b.business_id where s.slug = 'shop-b') = 'growth', 'admin can give a shop a package');
select test.check((select action from public.admin_audit_entries() limit 1) = 'shop.plan_set', 'package changes are logged');
select test.refused($$select public.admin_link_subscription((select id from public.admin_list_subscriptions() where email = 'unconfirmed@example.com'), (select id from public.admin_list_shops() where slug = 'shop-c'), '')$$, 'linking a payment needs a reason');
select public.admin_link_subscription((select id from public.admin_list_subscriptions() where email = 'unconfirmed@example.com'), (select id from public.admin_list_shops() where slug = 'shop-c'), 'Owner confirmed it by email');
select test.check((select business_slug from public.admin_list_subscriptions() where email = 'unconfirmed@example.com') = 'shop-c', 'admin can link an unmatched payment');
select test.check((select action from public.admin_audit_entries() limit 1) = 'subscription.linked', 'linking a payment is logged');
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select test.check((select source from public.business_plan((select id from public.businesses limit 1))) = 'manual', 'owner B sees the package an admin gave them');
select test.as_user('cdcdcdcd-0000-4000-8000-000000000004');
select test.check((select plan::text from public.business_plan((select id from public.businesses limit 1))) = 'growth', 'owner C has Growth once the payment is linked');
reset role;

\echo 'All database security tests passed.'
