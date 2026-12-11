-- Phone receptionist (Twilio Voice).
-- A shop answers calls once a Super Admin links its Twilio number. Each call is one conversation.

alter table public.businesses
  add column voice_phone_number text unique
    check (voice_phone_number ~ '^\+[1-9][0-9]{6,14}$');

alter table public.conversations
  add column call_sid text unique check (call_sid ~ '^CA[0-9a-f]{32}$');

create or replace function public.admin_set_voice_number(p_business_id uuid, p_number text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_new text := nullif(regexp_replace(coalesce(p_number, ''), '[\s()-]', '', 'g'), '');
begin
  perform public.admin_require_shop(p_business_id, p_reason);
  if v_new is not null and v_new !~ '^\+[1-9][0-9]{6,14}$' then
    raise exception 'Enter the number in international format, for example +447700900123' using errcode = '22023';
  end if;
  if v_new is not null and exists (select 1 from public.businesses where voice_phone_number = v_new and id <> p_business_id) then
    raise exception 'That phone number is already linked to another shop' using errcode = '23505';
  end if;
  select voice_phone_number into v_old from public.businesses where id = p_business_id;
  update public.businesses set voice_phone_number = v_new where id = p_business_id;
  perform public.log_admin_action(
    case when v_new is null then 'shop.phone_unlinked' else 'shop.phone_linked' end,
    p_business_id,
    jsonb_build_object('number', v_new, 'previous', v_old, 'reason', trim(p_reason)));
end $$;
revoke all on function public.admin_set_voice_number(uuid, text, text) from public, anon;
grant execute on function public.admin_set_voice_number(uuid, text, text) to authenticated;

create or replace function public.admin_voice_number(p_business_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_platform_admin();
  return (select voice_phone_number from public.businesses where id = p_business_id);
end $$;
revoke all on function public.admin_voice_number(uuid) from public, anon;
grant execute on function public.admin_voice_number(uuid) to authenticated;
