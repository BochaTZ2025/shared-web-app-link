UPDATE public.site_settings
SET payment_settings = jsonb_set(
      jsonb_set(coalesce(payment_settings, '{}'::jsonb), '{sonicpesa_enabled}', 'true'::jsonb, true),
      '{abliner_enabled}', 'true'::jsonb, true
    ),
    updated_at = now()
WHERE id = 1;

CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric, _phone text, _provider text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
  uid uuid := auth.uid(); bal numeric; tid uuid; wid uuid; minw numeric; maxw numeric; used numeric;
  is_agent boolean := false; c text; ps jsonb; lim jsonb; v_phone text; gateway_on boolean; network_prefix text;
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
    v_phone := regexp_replace(coalesce(_phone,''),'[^0-9]','','g');
    IF v_phone ~ '^0[67][0-9]{8}$' THEN v_phone := '255' || substr(v_phone,2); END IF;
    IF v_phone !~ '^255[67][0-9]{8}$' THEN RAISE EXCEPTION 'Weka namba sahihi ya Tanzania'; END IF;
    network_prefix := substr(v_phone,4,2);
    IF network_prefix IN ('72','74','75','76','79') THEN
      gateway_on := coalesce((ps->>'sonicpesa_enabled')::boolean,true);
      IF _provider IS DISTINCT FROM 'M-Pesa' THEN RAISE EXCEPTION 'Tanzania Vodacom withdrawal inatumia SonicPesa'; END IF;
    ELSIF network_prefix IN ('66','68','69','78','65','67','70','71','77','61','62') THEN
      gateway_on := coalesce((ps->>'abliner_enabled')::boolean,true);
      IF _provider IS DISTINCT FROM 'ABLINER' THEN RAISE EXCEPTION 'Tanzania Airtel, Yas na Halotel withdrawal inatumia Abliner'; END IF;
    ELSE
      RAISE EXCEPTION 'Mtandao wa simu haujatambuliwa';
    END IF;
  ELSE
    minw := coalesce((lim->>'min_withdrawal')::numeric,2000);
    maxw := coalesce((lim->>'max_withdrawal')::numeric,3000000);
    gateway_on := coalesce((lim->>'enabled')::boolean,true) AND coalesce((ps->>'abliner_enabled')::boolean,true);
    IF _phone IS NULL OR _phone !~ '^\+?2567[0-9]{8}$' THEN RAISE EXCEPTION 'Weka namba sahihi ya Uganda'; END IF;
    IF _provider IS DISTINCT FROM 'ABLINER' THEN RAISE EXCEPTION 'Uganda withdrawal inatumia Abliner'; END IF;
    v_phone := regexp_replace(_phone,'[^0-9]','','g');
  END IF;
  IF NOT gateway_on THEN RAISE EXCEPTION 'Malipo ya njia hii yamesitishwa kwa sasa'; END IF;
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