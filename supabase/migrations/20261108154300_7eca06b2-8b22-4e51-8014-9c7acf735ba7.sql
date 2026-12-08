CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric,_phone text,_provider text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); bal numeric; tid uuid; wid uuid; minw numeric; used numeric; daystart timestamptz := date_trunc('day',now() AT TIME ZONE 'Africa/Dar_es_Salaam') AT TIME ZONE 'Africa/Dar_es_Salaam';
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id=uid AND status<>'active') THEN RAISE EXCEPTION 'Account suspended'; END IF;
 SELECT coalesce((payment_settings->>'min_withdrawal')::numeric,2000) INTO minw FROM public.site_settings WHERE id=1;
 IF _amount IS NULL OR _amount<minw THEN RAISE EXCEPTION 'Minimum withdrawal is %',minw; END IF;
 IF _amount>15000000 THEN RAISE EXCEPTION 'Kiwango cha juu kwa siku ni TZS 15,000,000'; END IF;
 IF _phone IS NULL OR (_phone !~ '^\+?255[0-9]{9}$' AND _phone !~ '^0[67][0-9]{8}$') THEN RAISE EXCEPTION 'Enter a valid Tanzanian phone number'; END IF;
 IF _provider IS NULL OR _provider NOT IN('M-Pesa','Tigo Pesa','Airtel Money','HaloPesa') THEN RAISE EXCEPTION 'Unsupported provider'; END IF;
 SELECT balance INTO bal FROM public.wallets WHERE user_id=uid FOR UPDATE;
 IF bal IS NULL OR bal<_amount THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
 IF EXISTS(SELECT 1 FROM public.withdrawals WHERE user_id=uid AND status IN('pending','investigating','approved','processing')) THEN RAISE EXCEPTION 'Una malipo ya kutoa yanayoshughulikiwa'; END IF;
 SELECT coalesce(sum(amount),0) INTO used FROM public.withdrawals WHERE user_id=uid AND created_at>=daystart AND created_at<daystart+interval '1 day' AND status<>'rejected';
 IF used+_amount>15000000 THEN RAISE EXCEPTION 'Kikomo cha siku TZS 15,000,000; kilichobaki TZS %',greatest(15000000-used,0); END IF;
 UPDATE public.wallets SET balance=balance-_amount,updated_at=now() WHERE user_id=uid;
 INSERT INTO public.transactions(user_id,type,amount,status,reference,provider,phone,balance_after,note) VALUES(uid,'withdrawal',-_amount,'pending','WD-'||gen_random_uuid()::text,_provider,_phone,bal-_amount,'Withdrawal request') RETURNING id INTO tid;
 INSERT INTO public.withdrawals(user_id,transaction_id,amount,phone,provider) VALUES(uid,tid,_amount,_phone,_provider) RETURNING id INTO wid; RETURN wid;
END $$;
REVOKE ALL ON FUNCTION public.request_withdrawal(numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_withdrawal(numeric,text,text) TO authenticated;
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.user_limits(uuid)'::regprocedure) INTO definition;
 IF position('7000000::numeric' in definition)=0 THEN RAISE EXCEPTION 'Unexpected user_limits definition'; END IF;
 EXECUTE replace(definition,'7000000::numeric','15000000::numeric');
END $$;