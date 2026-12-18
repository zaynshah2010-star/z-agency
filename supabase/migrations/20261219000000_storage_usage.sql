-- How much of the database and file storage is used, for the Super Admin overview.
create or replace function public.admin_storage_usage()
returns table (database_bytes bigint, file_bytes bigint, voice_notes bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_files bigint := 0;
begin
  perform public.assert_platform_admin();
  -- Supabase Storage keeps file sizes here; plain Postgres (the test database) has no such table.
  if to_regclass('storage.objects') is not null then
    execute 'select coalesce(sum((metadata ->> ''size'')::bigint), 0) from storage.objects' into v_files;
  end if;
  return query select
    pg_database_size(current_database())::bigint,
    v_files,
    (select count(*) from public.feedback f where f.voice_path is not null)::bigint;
end $$;
revoke all on function public.admin_storage_usage() from public, anon;
grant execute on function public.admin_storage_usage() to authenticated;
