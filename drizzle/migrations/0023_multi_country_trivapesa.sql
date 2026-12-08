ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'TZ' CHECK (country IN ('TZ','KE','UG','RW'));
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS country_limits jsonb NOT NULL DEFAULT '{
 "KE":{"enabled":true,"min_stake":10,"max_stake":50000,"min_deposit":50,"max_deposit":250000,"min_withdrawal":100,"max_withdrawal":150000},
 "UG":{"enabled":true,"min_stake":500,"max_stake":2000000,"min_deposit":1000,"max_deposit":5000000,"min_withdrawal":2000,"max_withdrawal":3000000},
 "RW":{"enabled":true,"min_stake":100,"max_stake":500000,"min_deposit":500,"max_deposit":2000000,"min_withdrawal":1000,"max_withdrawal":1000000}
}'::jsonb;

CREATE OR REPLACE FUNCTION public.country_currency(_c text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE _c WHEN 'KE' THEN 'KES' WHEN 'UG' THEN 'UGX' WHEN 'RW' THEN 'RWF' ELSE 'TZS' END
$$;

CREATE OR REPLACE FUNCTION public.user_limits(_uid uuid)
RETURNS TABLE(country text, currency text, min_stake numeric, max_stake numeric, min_deposit numeric, max_deposit numeric, min_withdrawal numeric, max_withdrawal numeric, enabled boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c text; s public.site_settings; l jsonb;
BEGIN
  SELECT coalesce(p.country,'TZ') INTO c FROM public.profiles p WHERE p.id = _uid;
  c := coalesce(c,'TZ');
  SELECT * INTO s FROM public.site_settings WHERE id = 1;
  IF c = 'TZ' THEN
    RETURN QUERY SELECT 'TZ'::text, 'TZS'::text, s.min_stake, s.max_stake,
      coalesce((s.payment_settings->>'min_deposit')::numeric,1000), coalesce((s.payment_settings->>'max_deposit')::numeric,5000000),
      coalesce((s.payment_settings->>'min_withdrawal')::numeric,2000), 7000000::numeric, true;
  ELSE
    l := coalesce(s.country_limits->c,'{}'::jsonb);
    RETURN QUERY SELECT c, public.country_currency(c),
      coalesce((l->>'min_stake')::numeric,1), coalesce((l->>'max_stake')::numeric,1000000),
      coalesce((l->>'min_deposit')::numeric,1), coalesce((l->>'max_deposit')::numeric,1000000),
      coalesce((l->>'min_withdrawal')::numeric,1), coalesce((l->>'max_withdrawal')::numeric,1000000),
      coalesce((l->>'enabled')::boolean,true);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.user_limits(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_limits(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.my_limits()
RETURNS TABLE(country text, currency text, min_stake numeric, max_stake numeric, min_deposit numeric, max_deposit numeric, min_withdrawal numeric, max_withdrawal numeric, enabled boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT * FROM public.user_limits(auth.uid()) $$;
REVOKE ALL ON FUNCTION public.my_limits() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_limits() TO authenticated;

-- Signup: store country and set wallet currency.
CREATE OR REPLACE FUNCTION public.set_signup_country() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c text;
BEGIN
  c := upper(coalesce(new.raw_user_meta_data->>'country','TZ'));
  IF c NOT IN ('TZ','KE','UG','RW') THEN c := 'TZ'; END IF;
  UPDATE public.profiles SET country = c WHERE id = new.id;
  UPDATE public.wallets SET currency = public.country_currency(c) WHERE user_id = new.id;
  RETURN new;
END $$;
DROP TRIGGER IF EXISTS on_auth_user_country ON auth.users;
CREATE TRIGGER on_auth_user_country AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.set_signup_country();

-- TrivaPesa deposit settlement (service only).
CREATE OR REPLACE FUNCTION public.trivapesa_settle_deposit(_ref text, _paid boolean, _amount numeric, _currency text, _provider_ref text, _payload jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.transactions; cur text; nb numeric; rid uuid;
BEGIN
  SELECT * INTO t FROM public.transactions WHERE reference = _ref AND provider = 'TRIVAPESA' AND type = 'deposit' FOR UPDATE;
  IF t.id IS NULL THEN RETURN 'not_found'; END IF;
  IF t.status <> 'pending' THEN RETURN 'already_' || t.status; END IF;
  IF NOT _paid THEN
    UPDATE public.transactions SET status = 'failed', updated_at = now() WHERE id = t.id;
    RETURN 'failed';
  END IF;
  SELECT currency INTO cur FROM public.wallets WHERE user_id = t.user_id;
  IF _amount IS DISTINCT FROM t.amount OR _currency IS DISTINCT FROM cur THEN RAISE EXCEPTION 'Payment amount or currency mismatch'; END IF;
  IF nullif(_provider_ref,'') IS NULL THEN RAISE EXCEPTION 'Missing payment reference'; END IF;
  INSERT INTO public.payment_records(transaction_id, provider, provider_ref, payload, verified)
  VALUES (t.id, 'TRIVAPESA', 'triva-' || _provider_ref, _payload, true) ON CONFLICT (provider_ref) DO NOTHING RETURNING id INTO rid;
  IF rid IS NULL THEN RAISE EXCEPTION 'Payment reference already consumed'; END IF;
  UPDATE public.wallets SET balance = balance + t.amount, updated_at = now() WHERE user_id = t.user_id RETURNING balance INTO nb;
  IF nb IS NULL THEN RAISE EXCEPTION 'Wallet missing'; END IF;
  UPDATE public.transactions SET status = 'successful', balance_after = nb, updated_at = now() WHERE id = t.id;
  RETURN 'credited';
END $$;
REVOKE ALL ON FUNCTION public.trivapesa_settle_deposit(text,boolean,numeric,text,text,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trivapesa_settle_deposit(text,boolean,numeric,text,text,jsonb) TO service_role;

-- Patch existing functions in place to use per-country limits and accept TrivaPesa.
DO $mig$
DECLARE d text; o text;
BEGIN
  -- Bets
  d := pg_get_functiondef('public.place_bet_v2(uuid[],numeric,numeric[],boolean,uuid)'::regprocedure); o := d;
  d := replace(d, 'select * into s from public.site_settings where id = 1;',
    'select * into s from public.site_settings where id = 1; select l.min_stake, l.max_stake, l.currency into s.min_stake, s.max_stake, s.currency from public.user_limits(uid) l;');
  IF d = o THEN RAISE EXCEPTION 'place_bet_v2 patch failed'; END IF;
  d := replace(replace(d, 'Minimum stake is TSH %', 'Minimum stake is %'), 'Maximum stake is TSH %', 'Maximum stake is %');
  EXECUTE d;
  -- Aviator
  d := pg_get_functiondef('public.aviator_start(numeric)'::regprocedure); o := d;
  d := replace(d, 'select * into s from public.site_settings where id = 1;',
    'select * into s from public.site_settings where id = 1; select l.min_stake, l.max_stake, l.currency into s.min_stake, s.max_stake, s.currency from public.user_limits(uid) l;');
  IF d = o THEN RAISE EXCEPTION 'aviator_start patch failed'; END IF;
  EXECUTE d;
  -- Withdrawals
  d := pg_get_functiondef('public.request_withdrawal(numeric,text,text)'::regprocedure); o := d;
  d := replace(d, $q$SELECT coalesce((payment_settings->>'min_withdrawal')::numeric,2000) INTO minw FROM public.site_settings WHERE id=1;$q$,
    $q$SELECT l.min_withdrawal INTO minw FROM public.user_limits(uid) l; IF _amount>(SELECT l.max_withdrawal FROM public.user_limits(uid) l) THEN RAISE EXCEPTION 'Kiwango cha juu ni %',(SELECT l.max_withdrawal FROM public.user_limits(uid) l); END IF;$q$);
  d := replace(d, $q$IF _phone IS NULL OR (_phone !~ '^\+?255[0-9]{9}$' AND _phone !~ '^0[67][0-9]{8}$') THEN RAISE EXCEPTION 'Enter a valid Tanzanian phone number'; END IF;$q$,
    $q$IF _phone IS NULL OR (_phone !~ '^\+?(255|254|256|250)[0-9]{9}$' AND _phone !~ '^0[0-9]{9}$') THEN RAISE EXCEPTION 'Enter a valid phone number'; END IF; IF (SELECT l.country FROM public.user_limits(uid) l)<>'TZ' AND _provider<>'TrivaPesa' THEN RAISE EXCEPTION 'Unsupported provider'; END IF; IF (SELECT l.country FROM public.user_limits(uid) l)='TZ' AND _provider='TrivaPesa' THEN RAISE EXCEPTION 'Unsupported provider'; END IF;$q$);
  d := replace(d, $q$NOT IN('M-Pesa','Tigo Pesa','Airtel Money','HaloPesa')$q$, $q$NOT IN('M-Pesa','Tigo Pesa','Airtel Money','HaloPesa','TrivaPesa')$q$);
  IF position('user_limits' in d) = 0 OR position('TrivaPesa' in d) = 0 OR position('(255|254|256|250)' in d) = 0 THEN RAISE EXCEPTION 'request_withdrawal patch failed'; END IF;
  EXECUTE d;
  -- Payout receipts label the real gateway
  d := pg_get_functiondef('public.withdrawal_gateway_update(text,text,text,text,jsonb)'::regprocedure); o := d;
  d := replace(d, $q$values (w.transaction_id, 'ABLINER', _ref || '-paid'$q$, $q$values (w.transaction_id, coalesce(w.gateway_provider,'ABLINER'), _ref || '-paid'$q$);
  IF d = o THEN RAISE EXCEPTION 'withdrawal_gateway_update patch failed'; END IF;
  EXECUTE d;
  -- Bonus and KYC accept TrivaPesa deposits
  d := pg_get_functiondef('public.claim_bonus(uuid,text)'::regprocedure); o := d;
  d := replace(d, $q$t.provider in ('ABLINER', 'SONICPESA')$q$, $q$t.provider in ('ABLINER', 'SONICPESA', 'TRIVAPESA')$q$);
  IF d = o THEN RAISE EXCEPTION 'claim_bonus patch failed'; END IF;
  EXECUTE d;
  d := pg_get_functiondef('public.unlock_kyc_for_transaction(uuid)'::regprocedure); o := d;
  d := replace(d, $q$t.provider IN ('ABLINER','SONICPESA')$q$, $q$t.provider IN ('ABLINER','SONICPESA','TRIVAPESA')$q$);
  IF d = o THEN RAISE EXCEPTION 'unlock_kyc patch failed'; END IF;
  EXECUTE d;
END $mig$;