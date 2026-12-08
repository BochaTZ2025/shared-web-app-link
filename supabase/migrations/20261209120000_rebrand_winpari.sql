-- Rebrand stored site settings from BongoBet to WinPari.
update public.site_settings
set brand_name = 'WinPari',
    updated_at = now()
where id = 1
  and (brand_name is null or brand_name ~* 'bongo');

update public.site_settings
set homepage = jsonb_set(coalesce(homepage, '{}'::jsonb), '{footer,title}', '"WinPari"'::jsonb, true),
    updated_at = now()
where id = 1
  and homepage ? 'footer'
  and coalesce(homepage #>> '{footer,title}', '') ~* 'bongo';
