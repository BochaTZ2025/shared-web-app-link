CREATE OR REPLACE FUNCTION public.taifapay_begin_deposit(_user_id uuid,_amount numeric,_phone text,_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; lim record; t public.transactions; created_id uuid; ref text; cfg jsonb;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Not authorized'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=_user_id;
 SELECT payment_settings INTO cfg FROM public.site_settings WHERE id=1;
 SELECT * INTO lim FROM public.user_limits(_user_id);
 IF p.id IS NULL OR p.status<>'active' OR p.country<>'TZ' OR coalesce((cfg->>'taifapay_enabled')::boolean,false)=false OR NOT lim.enabled OR lim.currency<>'TZS' THEN RAISE EXCEPTION 'TaifaPay Tanzania deposit unavailable'; END IF;
 IF _request_id IS NULL OR _phone !~ '^255[67][0-9]{8}$' OR _amount IS NULL OR _amount<lim.min_deposit OR _amount>lim.max_deposit OR _amount<>round(_amount,2) THEN RAISE EXCEPTION 'Invalid deposit details'; END IF;
 ref:='TPD-'||_request_id;
 INSERT INTO public.transactions(user_id,type,amount,status,reference,provider,phone,note) VALUES(_user_id,'deposit',_amount,'pending',ref,'TAIFAPAY',_phone,'TaifaPay initiation started') ON CONFLICT(reference) DO NOTHING RETURNING id INTO created_id;
 SELECT * INTO t FROM public.transactions WHERE reference=ref FOR UPDATE;
 IF t.user_id IS DISTINCT FROM _user_id OR t.amount IS DISTINCT FROM _amount OR t.phone IS DISTINCT FROM _phone OR t.provider<>'TAIFAPAY' THEN RAISE EXCEPTION 'Request already used'; END IF;
 RETURN jsonb_build_object('id',t.id,'reference',ref,'created',created_id IS NOT NULL);
END $$;
REVOKE ALL ON FUNCTION public.taifapay_begin_deposit(uuid,numeric,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taifapay_begin_deposit(uuid,numeric,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.taifapay_settle_deposit(_reference text,_external_id text,_amount numeric,_currency text,_phone text,_status text,_payload jsonb) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.transactions; nb numeric; receipt uuid;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Not authorized'; END IF;
 SELECT * INTO t FROM public.transactions WHERE reference=_external_id AND provider='TAIFAPAY' AND type='deposit' FOR UPDATE;
 IF t.id IS NULL THEN RETURN 'not_found'; END IF;
 IF _reference IS NULL OR _reference='' OR t.gateway_order_id IS DISTINCT FROM _reference OR t.amount IS DISTINCT FROM _amount OR _currency IS DISTINCT FROM 'TZS' OR t.phone IS DISTINCT FROM _phone THEN RAISE EXCEPTION 'Payment identity mismatch'; END IF;
 IF _status NOT IN ('SUCCESS','CANCELLED','REJECTED','FAILED') THEN RETURN 'pending'; END IF;
 IF t.status<>'pending' THEN RETURN 'already_'||t.status; END IF;
 INSERT INTO public.payment_records(transaction_id,provider,provider_ref,payload,verified) VALUES(t.id,'TAIFAPAY','TAIFAPAY:'||_reference||':'||_status,_payload,true) ON CONFLICT(provider_ref) DO NOTHING RETURNING id INTO receipt;
 IF receipt IS NULL THEN RAISE EXCEPTION 'Payment reference already consumed'; END IF;
 IF _status='SUCCESS' THEN
  UPDATE public.wallets SET balance=balance+t.amount,updated_at=now() WHERE user_id=t.user_id RETURNING balance INTO nb;
  IF nb IS NULL THEN RAISE EXCEPTION 'Wallet missing'; END IF;
  UPDATE public.transactions SET status='successful',balance_after=nb,updated_at=now(),note='TaifaPay verified deposit' WHERE id=t.id;
  RETURN 'successful';
 END IF;
 UPDATE public.transactions SET status='failed',updated_at=now(),note='TaifaPay '||_status WHERE id=t.id;
 RETURN 'failed';
END $$;
REVOKE ALL ON FUNCTION public.taifapay_settle_deposit(text,text,numeric,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taifapay_settle_deposit(text,text,numeric,text,text,text,jsonb) TO service_role;
DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.unlock_kyc_for_transaction(uuid)'::regprocedure);
 IF position('''ABLINER'',''SONICPESA'',''TRIVAPESA''' in d)=0 THEN RAISE EXCEPTION 'KYC provider whitelist missing'; END IF;
 EXECUTE replace(d,'''ABLINER'',''SONICPESA'',''TRIVAPESA''','''ABLINER'',''SONICPESA'',''TRIVAPESA'',''TAIFAPAY''');
 d:=pg_get_functiondef('public.enqueue_payment_sms(uuid)'::regprocedure);
 IF position('''SONICPESA'',''ABLINER'',''TRIVAPESA''' in d)=0 THEN RAISE EXCEPTION 'SMS provider whitelist missing'; END IF;
 EXECUTE replace(d,'''SONICPESA'',''ABLINER'',''TRIVAPESA''','''SONICPESA'',''ABLINER'',''TRIVAPESA'',''TAIFAPAY''');
END $$;
UPDATE public.site_settings SET payment_settings=payment_settings||jsonb_build_object('taifapay_enabled',true),updated_at=now() WHERE id=1;