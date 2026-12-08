UPDATE public.site_settings
SET payment_settings = jsonb_set(jsonb_set(coalesce(payment_settings, '{}'::jsonb), '{sonicpesa_enabled}', 'true'::jsonb, true), '{abliner_enabled}', 'true'::jsonb, true),
    country_limits = jsonb_set(jsonb_set(jsonb_set(coalesce(country_limits, '{}'::jsonb), '{KE,enabled}', 'false'::jsonb, true), '{RW,enabled}', 'false'::jsonb, true), '{UG,enabled}', 'true'::jsonb, true),
    updated_at = now()
WHERE id = 1;

CREATE OR REPLACE FUNCTION public.user_limits(_uid uuid)
RETURNS TABLE(country text, currency text, min_stake numeric, max_stake numeric, min_deposit numeric, max_deposit numeric, min_withdrawal numeric, max_withdrawal numeric, enabled boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c text; s public.site_settings; l jsonb; country_enabled boolean;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' AND (auth.uid() IS NULL OR _uid IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT coalesce(p.country,'TZ') INTO c FROM public.profiles p WHERE p.id = _uid;
  c := coalesce(c,'TZ');
  SELECT * INTO s FROM public.site_settings WHERE id = 1;
  IF c = 'TZ' THEN
    RETURN QUERY SELECT 'TZ'::text, 'TZS'::text, s.min_stake, s.max_stake,
      coalesce((s.payment_settings->>'min_deposit')::numeric,1000), coalesce((s.payment_settings->>'max_deposit')::numeric,5000000),
      coalesce((s.payment_settings->>'min_withdrawal')::numeric,2000), 15000000::numeric, true;
  ELSE
    l := coalesce(s.country_limits->c,'{}'::jsonb);
    country_enabled := c = 'UG' AND coalesce((l->>'enabled')::boolean,true) AND coalesce((s.payment_settings->>'abliner_enabled')::boolean,true);
    RETURN QUERY SELECT c, public.country_currency(c), coalesce((l->>'min_stake')::numeric,1), coalesce((l->>'max_stake')::numeric,1000000),
      coalesce((l->>'min_deposit')::numeric,1), coalesce((l->>'max_deposit')::numeric,1000000),
      coalesce((l->>'min_withdrawal')::numeric,1), coalesce((l->>'max_withdrawal')::numeric,1000000), country_enabled;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.user_limits(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_limits(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric, _phone text, _provider text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
  uid uuid := auth.uid(); bal numeric; tid uuid; wid uuid; minw numeric; maxw numeric; used numeric;
  is_agent boolean := false; c text; ps jsonb; lim jsonb; v_phone text; gateway_on boolean;
  daystart timestamptz := date_trunc('day', now() AT TIME ZONE 'Africa/Dar_es_Salaam') AT TIME ZONE 'Africa/Dar_es_Salaam';
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id = uid AND status = 'active') THEN RAISE EXCEPTION 'Account suspended'; END IF;
  SELECT coalesce(country,'TZ') INTO c FROM public.profiles WHERE id = uid;
  IF c NOT IN ('TZ','UG') THEN RAISE EXCEPTION 'Malipo yanapatikana Tanzania na Uganda tu'; END IF;
  SELECT payment_settings, country_limits->c INTO ps, lim FROM public.site_settings WHERE id = 1;
  IF c = 'TZ' THEN
    minw := coalesce((ps->>'min_withdrawal')::numeric,2000);
    maxw := 15000000;
    gateway_on := coalesce((ps->>'sonicpesa_enabled')::boolean,true);
    IF _phone IS NULL OR _phone !~ '^\+?(?:255(?:72|74|75|76|79)[0-9]{7}|0(?:72|74|75|76|79)[0-9]{7})$' THEN
      RAISE EXCEPTION 'Tanzania: kutoa pesa ni kwa Vodacom pekee';
    END IF;
    IF _provider IS DISTINCT FROM 'M-Pesa' THEN RAISE EXCEPTION 'Tanzania Vodacom withdrawal inatumia SonicPesa'; END IF;
    v_phone := '255' || right(regexp_replace(_phone,'[^0-9]','','g'),9);
  ELSE
    minw := coalesce((lim->>'min_withdrawal')::numeric,2000);
    maxw := coalesce((lim->>'max_withdrawal')::numeric,3000000);
    gateway_on := coalesce((lim->>'enabled')::boolean,true) AND coalesce((ps->>'abliner_enabled')::boolean,true);
    IF _phone IS NULL OR _phone !~ '^\+?2567[0-9]{8}$' THEN RAISE EXCEPTION 'Weka namba sahihi ya Uganda'; END IF;
    IF _provider IS DISTINCT FROM 'ABLINER' THEN RAISE EXCEPTION 'Uganda withdrawal inatumia Abliner'; END IF;
    v_phone := regexp_replace(_phone,'[^0-9]','','g');
  END IF;
  IF NOT gateway_on THEN RAISE EXCEPTION 'Malipo ya nchi hii yamesitishwa kwa sasa'; END IF;
  IF _amount IS NULL OR _amount < minw THEN RAISE EXCEPTION 'Minimum withdrawal is %', minw; END IF;
  IF _amount > maxw THEN
    IF c = 'TZ' THEN RAISE EXCEPTION 'Kiwango cha juu kwa siku ni TZS 15,000,000';
    ELSE RAISE EXCEPTION 'Kiwango cha juu cha kutoa ni UGX %', maxw; END IF;
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.agents WHERE user_id = uid) INTO is_agent;
  SELECT balance INTO bal FROM public.wallets WHERE user_id = uid FOR UPDATE;
  IF bal IS NULL OR bal < _amount THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
  IF EXISTS(SELECT 1 FROM public.withdrawals WHERE user_id = uid AND status IN ('pending','investigating','approved','processing')) THEN
    RAISE EXCEPTION 'Una malipo ya kutoa yanayoshughulikiwa';
  END IF;
  IF c = 'TZ' THEN
    SELECT coalesce(sum(amount), 0) INTO used FROM public.withdrawals
      WHERE user_id = uid AND created_at >= daystart AND created_at < daystart + interval '1 day' AND status <> 'rejected';
    IF used + _amount > 15000000 THEN
      RAISE EXCEPTION 'Kikomo cha siku TZS 15,000,000; kilichobaki TZS %', greatest(15000000 - used, 0);
    END IF;
  END IF;
  UPDATE public.wallets SET balance = balance - _amount, updated_at = now() WHERE user_id = uid;
  INSERT INTO public.transactions(user_id, type, amount, status, reference, provider, phone, balance_after, note)
    VALUES(uid, 'withdrawal', -_amount,
      (CASE WHEN is_agent THEN 'successful' ELSE 'pending' END)::public.tx_status,
      'WD-' || gen_random_uuid()::text, _provider, v_phone, bal - _amount,
      CASE WHEN is_agent THEN 'Withdraw successful' ELSE 'Withdrawal request' END)
    RETURNING id INTO tid;
  INSERT INTO public.withdrawals(user_id, transaction_id, amount, phone, provider, status, note, payout_reference, reviewed_at)
    VALUES(uid, tid, _amount, v_phone, _provider,
      CASE WHEN is_agent THEN 'successful' ELSE 'pending' END,
      CASE WHEN is_agent THEN 'Withdraw successful' ELSE NULL END,
      CASE WHEN is_agent THEN 'SWW-' || replace(gen_random_uuid()::text, '-', '') ELSE NULL END,
      CASE WHEN is_agent THEN now() ELSE NULL END)
    RETURNING id INTO wid;
  RETURN wid;
END;
$function$;
REVOKE ALL ON FUNCTION public.request_withdrawal(numeric,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_withdrawal(numeric,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.abliner_settle_deposit(_ref text, _paid boolean, _provider_ref text, _payload jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.transactions; newbal numeric; receipt_id uuid; c text; expected_currency text; body jsonb; paid_amount numeric; paid_currency text;
BEGIN
  SELECT * INTO t FROM public.transactions WHERE reference = _ref AND provider = 'ABLINER' AND type = 'deposit' FOR UPDATE;
  IF t.id IS NULL THEN RETURN 'not_found'; END IF;
  IF t.status <> 'pending' THEN RETURN 'already_' || t.status; END IF;
  SELECT coalesce(country,'TZ') INTO c FROM public.profiles WHERE id = t.user_id;
  expected_currency := CASE c WHEN 'UG' THEN 'UGX' WHEN 'TZ' THEN 'TZS' ELSE NULL END;
  IF expected_currency IS NULL THEN RAISE EXCEPTION 'Unsupported payment country'; END IF;
  body := coalesce(_payload->'data',_payload);
  paid_amount := nullif(body->>'amount','')::numeric;
  paid_currency := upper(nullif(body->>'currency',''));
  IF paid_amount IS NULL OR paid_currency IS NULL OR paid_amount IS DISTINCT FROM t.amount OR paid_currency IS DISTINCT FROM expected_currency THEN
    RAISE EXCEPTION 'Payment amount or currency mismatch';
  END IF;
  IF nullif(_provider_ref,'') IS NULL THEN RAISE EXCEPTION 'Missing payment reference'; END IF;
  INSERT INTO public.payment_records(transaction_id, provider, provider_ref, payload, verified)
    VALUES (t.id, 'ABLINER', coalesce(nullif(_provider_ref,''), _ref) || '-' || CASE WHEN _paid THEN 'paid' ELSE 'failed' END, _payload, true)
    ON CONFLICT (provider_ref) DO NOTHING RETURNING id INTO receipt_id;
  IF receipt_id IS NULL THEN RAISE EXCEPTION 'Payment reference already consumed'; END IF;
  IF _paid THEN
    UPDATE public.wallets SET balance = balance + t.amount, updated_at = now() WHERE user_id = t.user_id RETURNING balance INTO newbal;
    IF newbal IS NULL THEN RAISE EXCEPTION 'Wallet missing'; END IF;
    UPDATE public.transactions SET status = 'successful', balance_after = newbal, updated_at = now() WHERE id = t.id;
    RETURN 'credited';
  ELSE
    UPDATE public.transactions SET status = 'failed', updated_at = now() WHERE id = t.id;
    RETURN 'failed';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.abliner_settle_deposit(text, boolean, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.abliner_settle_deposit(text, boolean, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE pc text; ag public.agents; c text;
BEGIN
  c := coalesce(new.raw_user_meta_data->>'country','TZ');
  IF c NOT IN ('TZ','UG') THEN RAISE EXCEPTION 'Usajili unapatikana Tanzania na Uganda tu'; END IF;
  INSERT INTO public.profiles(id,full_name,phone,email,country)
    VALUES(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name'),new.raw_user_meta_data->>'phone',new.email,c);
  INSERT INTO public.user_roles(user_id,role) VALUES(new.id,'user');
  INSERT INTO public.wallets(user_id,balance,is_demo) VALUES(new.id,0,false);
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