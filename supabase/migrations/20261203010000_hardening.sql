-- Hardening from the Supabase security advisor.
-- Supabase grants EXECUTE on new functions to anon and authenticated by default, so internal trigger
-- functions are taken back out of the public API, and trigger helpers get a fixed search_path.

revoke all on function public.create_default_ai_settings() from public, anon, authenticated;
revoke all on function public.set_business_owner_email() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.prevent_audit_log_changes() from public, anon, authenticated;

alter function public.set_updated_at() set search_path = '';
alter function public.prevent_audit_log_changes() set search_path = '';
