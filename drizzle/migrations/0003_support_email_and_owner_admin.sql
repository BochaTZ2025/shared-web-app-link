update public.site_settings set support_email = 'Suportsportwinbet@gmail.com' where id = 1;
alter table public.site_settings alter column support_email set default 'Suportsportwinbet@gmail.com';
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, phone, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.raw_user_meta_data->>'phone', new.email);
  insert into public.user_roles(user_id, role) values (new.id, 'user');
  if new.email = '255661672880@sportwin.app' then
    insert into public.user_roles(user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  insert into public.wallets(user_id, balance, is_demo) values (new.id, 0, false);
  return new;
end $$;
delete from public.user_roles r using auth.users u where u.id = r.user_id and r.role in ('admin','moderator') and u.email <> '255661672880@sportwin.app';
insert into public.user_roles(user_id, role) select id, 'admin' from auth.users where email = '255661672880@sportwin.app' on conflict do nothing;