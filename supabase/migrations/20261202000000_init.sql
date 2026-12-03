-- Zagency: initial schema
-- Multi-tenant: every row belongs to a business, and every business belongs to one owner (auth.users).
-- Owners reach their data through Row Level Security. Customer-facing chat runs on the server with the
-- service role and is always scoped to one business by the server code.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.conversation_channel as enum ('web', 'whatsapp', 'phone');
create type public.conversation_status as enum ('active', 'needs_human', 'closed');
create type public.message_sender as enum ('customer', 'assistant', 'staff', 'system');
create type public.handover_status as enum ('new', 'in_progress', 'resolved');
create type public.handover_reason as enum (
  'human_requested',
  'complaint',
  'refund_or_payment',
  'not_understood',
  'unusual_booking',
  'missing_information',
  'technical_error'
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Businesses
-- ---------------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$'),
  business_name text not null check (char_length(business_name) between 1 and 120),
  address text check (char_length(address) <= 300),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 200),
  -- { "mon": { "closed": false, "open": "09:00", "close": "18:00" }, ... }
  opening_hours jsonb not null default '{}'::jsonb,
  booking_url text check (booking_url is null or booking_url ~* '^https://'),
  policies text check (char_length(policies) <= 4000),
  human_contact_name text check (char_length(human_contact_name) <= 80),
  human_contact_phone text check (char_length(human_contact_phone) <= 40),
  human_contact_email text check (char_length(human_contact_email) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Version 1: one business per owner account.
create unique index businesses_owner_id_key on public.businesses (owner_id);
create trigger businesses_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- AI settings (one row per business, created automatically)
-- ---------------------------------------------------------------------------
create table public.ai_settings (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  assistant_enabled boolean not null default true,
  welcome_message text not null
    default 'Hi! I''m the virtual receptionist. Ask me about prices, opening times, where we are or how to book.'
    check (char_length(welcome_message) between 1 and 500),
  tone text not null default 'friendly' check (tone in ('friendly', 'professional', 'relaxed')),
  custom_instructions text check (char_length(custom_instructions) <= 2000),
  -- Optional Slack / Discord / Zapier / Make webhook that receives handover alerts
  handover_webhook_url text check (handover_webhook_url is null or handover_webhook_url ~* '^https://'),
  updated_at timestamptz not null default now()
);
create trigger ai_settings_updated_at before update on public.ai_settings
  for each row execute function public.set_updated_at();

create or replace function public.create_default_ai_settings()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.ai_settings (business_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger businesses_default_ai_settings after insert on public.businesses
  for each row execute function public.create_default_ai_settings();

-- ---------------------------------------------------------------------------
-- Knowledge: services, staff, FAQs
-- ---------------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  service_name text not null check (char_length(service_name) between 1 and 120),
  description text check (char_length(description) <= 500),
  price numeric(8, 2) check (price is null or price >= 0),
  price_from boolean not null default false,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 5 and 600),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index services_business_id_idx on public.services (business_id, sort_order);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  role text check (char_length(role) <= 120),
  created_at timestamptz not null default now()
);
create index staff_business_id_idx on public.staff (business_id);

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  question text not null check (char_length(question) between 1 and 300),
  answer text not null check (char_length(answer) between 1 and 1500),
  created_at timestamptz not null default now()
);
create index faqs_business_id_idx on public.faqs (business_id);

-- ---------------------------------------------------------------------------
-- Conversations, messages, handovers (shared by every channel)
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_name text check (char_length(customer_name) <= 80),
  customer_contact text check (char_length(customer_contact) <= 200),
  channel public.conversation_channel not null default 'web',
  status public.conversation_status not null default 'active',
  escalated boolean not null default false,
  unclear_count integer not null default 0,
  message_count integer not null default 0,
  last_message_preview text check (char_length(last_message_preview) <= 200),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, business_id)
);
create index conversations_business_recent_idx on public.conversations (business_id, last_message_at desc);
create index conversations_business_created_idx on public.conversations (business_id, created_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  business_id uuid not null,
  sender public.message_sender not null,
  message text not null check (char_length(message) between 1 and 4000),
  created_at timestamptz not null default now(),
  -- a message can only ever belong to a conversation of the same business
  foreign key (conversation_id, business_id)
    references public.conversations (id, business_id) on delete cascade
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);
create index messages_business_idx on public.messages (business_id);

create table public.handover_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  conversation_id uuid not null,
  reason public.handover_reason not null,
  details text check (char_length(details) <= 1000),
  customer_name text check (char_length(customer_name) <= 80),
  customer_contact text check (char_length(customer_contact) <= 200),
  status public.handover_status not null default 'new',
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (conversation_id, business_id)
    references public.conversations (id, business_id) on delete cascade
);
create index handover_business_status_idx on public.handover_requests (business_id, status, created_at desc);
-- at most one open handover per conversation
create unique index handover_one_open_per_conversation
  on public.handover_requests (conversation_id) where status <> 'resolved';
create trigger handover_requests_updated_at before update on public.handover_requests
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Rate limiting (server only, works across serverless instances)
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0
);

create or replace function public.check_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  insert into public.rate_limits as r (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update set
    count = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.count + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning count into v_count;

  -- occasional housekeeping
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_count <= p_limit;
end $$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.businesses enable row level security;
alter table public.ai_settings enable row level security;
alter table public.services enable row level security;
alter table public.staff enable row level security;
alter table public.faqs enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.handover_requests enable row level security;
alter table public.rate_limits enable row level security;

-- Anonymous visitors never read tables directly; the chat API runs on the server.
revoke all on public.businesses, public.ai_settings, public.services, public.staff, public.faqs,
  public.conversations, public.messages, public.handover_requests, public.rate_limits from anon;
revoke all on public.rate_limits from authenticated;

create or replace function public.owns_business(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.businesses b where b.id = p_business_id and b.owner_id = auth.uid()
  );
$$;
revoke all on function public.owns_business(uuid) from public, anon;
grant execute on function public.owns_business(uuid) to authenticated;

-- businesses
create policy "Owners read their business" on public.businesses
  for select to authenticated using (owner_id = auth.uid());
create policy "Owners create their business" on public.businesses
  for insert to authenticated with check (owner_id = auth.uid());
create policy "Owners update their business" on public.businesses
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "Owners delete their business" on public.businesses
  for delete to authenticated using (owner_id = auth.uid());

-- knowledge + settings: full control over own rows only
create policy "Owners manage AI settings" on public.ai_settings
  for all to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));
create policy "Owners manage services" on public.services
  for all to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));
create policy "Owners manage staff" on public.staff
  for all to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));
create policy "Owners manage FAQs" on public.faqs
  for all to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));

-- conversations: owners read and update status; creation happens server-side
create policy "Owners read conversations" on public.conversations
  for select to authenticated using (public.owns_business(business_id));
create policy "Owners update conversations" on public.conversations
  for update to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));
create policy "Owners delete conversations" on public.conversations
  for delete to authenticated using (public.owns_business(business_id));

-- messages: read only for owners
create policy "Owners read messages" on public.messages
  for select to authenticated using (public.owns_business(business_id));

-- handovers: owners read and update status
create policy "Owners read handovers" on public.handover_requests
  for select to authenticated using (public.owns_business(business_id));
create policy "Owners update handovers" on public.handover_requests
  for update to authenticated using (public.owns_business(business_id)) with check (public.owns_business(business_id));
