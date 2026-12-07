-- WhatsApp receptionist.
-- A shop is reachable on WhatsApp once a Super Admin links its WhatsApp phone number ID (from Meta).
-- Owners can't set or change it. Messages arrive at /api/webhooks/whatsapp, signed by Meta.

alter table public.businesses
  add column whatsapp_phone_number_id text unique
    check (whatsapp_phone_number_id ~ '^[0-9]{5,30}$');

-- The customer's WhatsApp ID on a WhatsApp conversation, so their next message continues it.
alter table public.conversations
  add column wa_id text check (wa_id ~ '^[0-9]{5,20}$');
create index conversations_whatsapp_idx on public.conversations (business_id, wa_id, last_message_at desc)
  where channel = 'whatsapp';

-- Each incoming WhatsApp message is handled once, however many times Meta delivers it.
create table public.whatsapp_inbound (
  wamid text primary key check (char_length(wamid) <= 255),
  received_at timestamptz not null default now()
);
alter table public.whatsapp_inbound enable row level security;
revoke all on public.whatsapp_inbound from anon, authenticated;

create or replace function public.admin_set_whatsapp_number(p_business_id uuid, p_phone_number_id text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_new text := nullif(trim(coalesce(p_phone_number_id, '')), '');
begin
  perform public.admin_require_shop(p_business_id, p_reason);
  if v_new is not null and v_new !~ '^[0-9]{5,30}$' then
    raise exception 'The phone number ID is the long number from Meta''s API Setup page (digits only)' using errcode = '22023';
  end if;
  if v_new is not null and exists (select 1 from public.businesses where whatsapp_phone_number_id = v_new and id <> p_business_id) then
    raise exception 'That WhatsApp number is already linked to another shop' using errcode = '23505';
  end if;
  select whatsapp_phone_number_id into v_old from public.businesses where id = p_business_id;
  update public.businesses set whatsapp_phone_number_id = v_new where id = p_business_id;
  perform public.log_admin_action(
    case when v_new is null then 'shop.whatsapp_unlinked' else 'shop.whatsapp_linked' end,
    p_business_id,
    jsonb_build_object('phone_number_id', v_new, 'previous', v_old, 'reason', trim(p_reason)));
end $$;
revoke all on function public.admin_set_whatsapp_number(uuid, text, text) from public, anon;
grant execute on function public.admin_set_whatsapp_number(uuid, text, text) to authenticated;

create or replace function public.admin_whatsapp_number(p_business_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_platform_admin();
  return (select whatsapp_phone_number_id from public.businesses where id = p_business_id);
end $$;
revoke all on function public.admin_whatsapp_number(uuid) from public, anon;
grant execute on function public.admin_whatsapp_number(uuid) to authenticated;
