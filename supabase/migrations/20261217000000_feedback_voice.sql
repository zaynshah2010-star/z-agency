-- Voice notes on customer feedback. The customer records up to a minute on the feedback page; the file
-- goes into a private storage bucket that only the server (service role) can read or write. Owners play
-- it from the Takings page through a short-lived signed link the server makes after checking the row is theirs.

alter table public.feedback
  add column voice_path text check (voice_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webm|ogg|m4a|mp3)$'),
  add column voice_seconds smallint check (voice_seconds between 1 and 60),
  add column voice_transcript text check (char_length(voice_transcript) between 1 and 2000),
  add constraint feedback_voice_pair check ((voice_path is null) = (voice_seconds is null));
-- Owners already have select on the whole table; these columns are written only by the server.

-- The bucket. Skipped where Supabase Storage isn't installed (the plain Postgres used for tests).
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('feedback-voice', 'feedback-voice', false, 2097152, array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;
-- No storage policies are added for this bucket, so signed-in users and visitors can't list, read or upload.
