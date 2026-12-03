-- Super Admin (our private control panel) and Barbershop dashboards (each customer's private workspace).
--
-- Security model
-- * The admin role lives in public.platform_admins. Nobody can add themselves: rows are inserted by hand
--   in the Supabase SQL editor.
-- * Every admin read and write goes through a SECURITY DEFINER function below that first checks the caller
--   is an admin. The check is inside Postgres, so changing a URL or calling the API directly gets nothing.
-- * Sensitive admin actions are written to admin_audit_log in the same transaction. The log is append-only.
-- * Customer conversations are locked. An admin must open time-limited support access with a written
--   reason; that is logged and visible to the shop owner.

-- ---------------------------------------------------------------------------
-- Admin role
--   insert into public.platform_admins (user_id) select id from auth.users where email = 'you@example.com';
-- ---------------------------------------------------------------------------
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

create or replace function public.assert_platform_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
end $$;
revoke all on function public.assert_platform_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Suspension and owner email on businesses
-- ---------------------------------------------------------------------------
alter table public.businesses
  add column suspended boolean not null default false,
  add column suspended_at timestamptz,
  add column owner_email text;

create or replace function public.set_business_owner_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select email into new.owner_email from auth.users where id = new.owner_id;
  return new;
end $$;
create trigger businesses_owner_email before insert on public.businesses
  for each row execute function public.set_business_owner_email();

update public.businesses b set owner_email = u.email from auth.users u where u.id = b.owner_id;

-- Barbershop owners may only write their shop details, never suspension, ownership or owner email.
revoke insert, update on public.businesses from authenticated;
grant insert (owner_id, slug, business_name, address, phone, email, opening_hours, booking_url, policies,
  human_contact_name, human_contact_phone, human_contact_email) on public.businesses to authenticated;
grant update (slug, business_name, address, phone, email, opening_hours, booking_url, policies,
  human_contact_name, human_contact_phone, human_contact_email) on public.businesses to authenticated;

-- ---------------------------------------------------------------------------
-- Audit log (append-only)
-- ---------------------------------------------------------------------------
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_user_id uuid not null,
  admin_email text,
  action text not null,
  business_id uuid references public.businesses (id) on delete set null,
  business_name text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index admin_audit_log_business_idx on public.admin_audit_log (business_id, created_at desc);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;

create or replace function public.prevent_audit_log_changes()
returns trigger language plpgsql as $$
begin
  raise exception 'The admin audit log is append-only';
end $$;
create trigger admin_audit_log_no_update before update or delete on public.admin_audit_log
  for each row execute function public.prevent_audit_log_changes();
create trigger admin_audit_log_no_truncate before truncate on public.admin_audit_log
  for each statement execute function public.prevent_audit_log_changes();

create or replace function public.log_admin_action(p_action text, p_business_id uuid, p_details jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.admin_audit_log (admin_user_id, admin_email, action, business_id, business_name, details)
  values (
    auth.uid(),
    (select email from auth.users where id = auth.uid()),
    p_action,
    p_business_id,
    (select business_name from public.businesses where id = p_business_id),
    coalesce(p_details, '{}'::jsonb)
  );
end $$;
revoke all on function public.log_admin_action(text, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Support access to a shop's conversations (time-limited, with a reason)
-- ---------------------------------------------------------------------------
create table public.support_access_grants (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 500),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index support_access_lookup_idx on public.support_access_grants (admin_user_id, business_id, expires_at desc);
alter table public.support_access_grants enable row level security;
revoke all on public.support_access_grants from anon, authenticated;

create or replace function public.has_support_access(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.support_access_grants
    where admin_user_id = auth.uid() and business_id = p_business_id and expires_at > now()
  );
$$;
revoke all on function public.has_support_access(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin API. Each function refuses non-admins before doing anything.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_shops()
returns table (
  id uuid, slug text, business_name text, owner_email text, address text, phone text, email text,
  booking_url text, has_hours boolean, created_at timestamptz, suspended boolean, suspended_at timestamptz,
  assistant_enabled boolean, services_count bigint, conversations_30d bigint, conversations_total bigint,
  escalated_30d bigint, open_handovers bigint, last_activity timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  return query
  select
    b.id, b.slug, b.business_name, b.owner_email, b.address, b.phone, b.email, b.booking_url,
    b.opening_hours <> '{}'::jsonb, b.created_at, b.suspended, b.suspended_at,
    coalesce(s.assistant_enabled, true),
    (select count(*) from public.services x where x.business_id = b.id),
    (select count(*) from public.conversations c where c.business_id = b.id and c.created_at > now() - interval '30 days'),
    (select count(*) from public.conversations c where c.business_id = b.id),
    (select count(*) from public.conversations c where c.business_id = b.id and c.escalated and c.created_at > now() - interval '30 days'),
    (select count(*) from public.handover_requests h where h.business_id = b.id and h.status <> 'resolved'),
    (select max(c.last_message_at) from public.conversations c where c.business_id = b.id)
  from public.businesses b
  left join public.ai_settings s on s.business_id = b.id
  order by b.created_at desc;
end $$;

create or replace function public.admin_set_shop_suspended(p_business_id uuid, p_suspended boolean, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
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
  perform public.log_admin_action(
    case when p_suspended then 'shop.paused' else 'shop.reactivated' end,
    p_business_id,
    jsonb_build_object('reason', nullif(trim(p_reason), ''))
  );
end $$;

create or replace function public.admin_open_support_access(p_business_id uuid, p_reason text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_expires timestamptz := now() + interval '30 minutes';
begin
  perform public.assert_platform_admin();
  if char_length(coalesce(trim(p_reason), '')) < 10 then
    raise exception 'Write a reason of at least 10 characters' using errcode = '22023';
  end if;
  if not exists (select 1 from public.businesses where id = p_business_id) then
    raise exception 'Shop not found' using errcode = 'P0002';
  end if;
  insert into public.support_access_grants (admin_user_id, business_id, reason, expires_at)
  values (auth.uid(), p_business_id, trim(p_reason), v_expires);
  perform public.log_admin_action('conversations.access_opened', p_business_id,
    jsonb_build_object('reason', trim(p_reason), 'expires_at', v_expires));
  return v_expires;
end $$;

create or replace function public.admin_support_access_expiry(p_business_id uuid)
returns timestamptz language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  return (
    select max(expires_at) from public.support_access_grants
    where admin_user_id = auth.uid() and business_id = p_business_id and expires_at > now()
  );
end $$;

create or replace function public.admin_list_conversations(p_business_id uuid)
returns table (
  id uuid, customer_name text, customer_contact text, status public.conversation_status, escalated boolean,
  message_count integer, last_message_preview text, last_message_at timestamptz, created_at timestamptz
) language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  if not public.has_support_access(p_business_id) then
    raise exception 'Open support access first' using errcode = '42501';
  end if;
  return query
  select c.id, c.customer_name, c.customer_contact, c.status, c.escalated, c.message_count,
         c.last_message_preview, c.last_message_at, c.created_at
  from public.conversations c
  where c.business_id = p_business_id
  order by c.last_message_at desc
  limit 100;
end $$;

create or replace function public.admin_conversation_messages(p_conversation_id uuid)
returns table (sender public.message_sender, message text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
begin
  perform public.assert_platform_admin();
  select c.business_id into v_business from public.conversations c where c.id = p_conversation_id;
  if v_business is null or not public.has_support_access(v_business) then
    raise exception 'Open support access first' using errcode = '42501';
  end if;
  perform public.log_admin_action('conversation.viewed', v_business, jsonb_build_object('conversation_id', p_conversation_id));
  return query
  select m.sender, m.message, m.created_at from public.messages m
  where m.conversation_id = p_conversation_id
  order by m.created_at;
end $$;

create or replace function public.admin_audit_entries(p_limit integer default 100)
returns table (
  id bigint, created_at timestamptz, admin_email text, action text, business_id uuid, business_name text, details jsonb
) language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  return query
  select a.id, a.created_at, a.admin_email, a.action, a.business_id, a.business_name, a.details
  from public.admin_audit_log a
  order by a.created_at desc
  limit least(greatest(p_limit, 1), 500);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_list_shops()',
    'admin_set_shop_suspended(uuid, boolean, text)',
    'admin_open_support_access(uuid, text)',
    'admin_support_access_expiry(uuid)',
    'admin_list_conversations(uuid)',
    'admin_conversation_messages(uuid)',
    'admin_audit_entries(integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Transparency for shop owners: when did support open their conversations, and why?
-- ---------------------------------------------------------------------------
create or replace function public.my_support_access_log()
returns table (opened_at timestamptz, expires_at timestamptz, reason text)
language sql stable security definer set search_path = public as $$
  select g.created_at, g.expires_at, g.reason
  from public.support_access_grants g
  join public.businesses b on b.id = g.business_id
  where b.owner_id = auth.uid()
  order by g.created_at desc
  limit 50;
$$;
revoke all on function public.my_support_access_log() from public, anon;
grant execute on function public.my_support_access_log() to authenticated;
