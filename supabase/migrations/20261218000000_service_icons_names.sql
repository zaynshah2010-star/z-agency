-- Pictures and translated names for services, so the till works for barbers who don't read English.
-- icon: null means "pick from the name". name_i18n: {"en","ar","ur","hi"}, short plain text, filled in
-- automatically when the owner saves a service (they can correct any of them).
alter table public.services
  add column icon text check (icon in ('haircut', 'fade', 'beard', 'shave', 'kids', 'wash', 'color', 'styling', 'eyebrows', 'facial', 'massage', 'towel', 'other')),
  add column name_i18n jsonb check (
    name_i18n is null
    or (jsonb_typeof(name_i18n) = 'object' and pg_column_size(name_i18n) <= 2048 and name_i18n - array['en', 'ar', 'ur', 'hi'] = '{}'::jsonb)
  );
-- Owners already manage their own services (RLS "Owners manage services"); these columns follow the same rule.
