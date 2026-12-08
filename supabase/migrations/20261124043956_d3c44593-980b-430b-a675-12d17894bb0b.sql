CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE pc text; ag public.agents; c text;
BEGIN
  c := coalesce(new.raw_user_meta_data->>'country','TZ');
  IF c NOT IN ('TZ','UG') THEN RAISE EXCEPTION 'Usajili unapatikana Tanzania na Uganda tu'; END IF;
  INSERT INTO public.profiles(id,full_name,phone,email,country)
    VALUES(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name'),new.raw_user_meta_data->>'phone',new.email,c);
  INSERT INTO public.user_roles(user_id,role) VALUES(new.id,'user');
  INSERT INTO public.wallets(user_id,balance,is_demo,currency) VALUES(new.id,0,false,public.country_currency(c));
  pc:=upper(trim(coalesce(new.raw_user_meta_data->>'promo_code','')));
  IF pc<>'' THEN
    SELECT * INTO ag FROM public.agents WHERE promo_code=pc AND status='active';
    IF ag.user_id IS NOT NULL AND ag.user_id<>new.id THEN
      INSERT INTO public.referral_attributions(user_id,agent_id,promo_code) VALUES(new.id,ag.user_id,pc) ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN new;
END $$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM public,anon,authenticated;