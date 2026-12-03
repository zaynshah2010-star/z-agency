-- Demo requests from the website's "Book a demo" form.
-- Stored by the server; only Super Admins can read or update them (through admin_* functions).

create type public.demo_request_status as enum ('new', 'contacted', 'closed');

create table public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  shop_name text not null check (char_length(shop_name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200),
  phone text check (char_length(phone) <= 40),
  package text not null default 'unsure' check (package in ('starter', 'growth', 'complete', 'unsure')),
  message text check (char_length(message) <= 1000),
  status public.demo_request_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index demo_requests_created_idx on public.demo_requests (created_at desc);
create trigger demo_requests_updated_at before update on public.demo_requests
  for each row execute function public.set_updated_at();

alter table public.demo_requests enable row level security;
revoke all on public.demo_requests from anon, authenticated;

create or replace function public.admin_list_demo_requests(p_limit integer default 200)
returns setof public.demo_requests
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  return query
  select * from public.demo_requests order by created_at desc limit least(greatest(p_limit, 1), 500);
end $$;

create or replace function public.admin_set_demo_request_status(p_id uuid, p_status public.demo_request_status)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  update public.demo_requests set status = p_status where id = p_id;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
end $$;

revoke all on function public.admin_list_demo_requests(integer) from public, anon;
grant execute on function public.admin_list_demo_requests(integer) to authenticated;
revoke all on function public.admin_set_demo_request_status(uuid, public.demo_request_status) from public, anon;
grant execute on function public.admin_set_demo_request_status(uuid, public.demo_request_status) to authenticated;
