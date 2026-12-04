-- WhatsApp and phone waitlists reuse the demo request inbox, so Super Admin sees every lead in one place.
alter table public.demo_requests
  add column request_type text not null default 'demo'
  check (request_type in ('demo', 'whatsapp_waitlist', 'phone_waitlist'));
