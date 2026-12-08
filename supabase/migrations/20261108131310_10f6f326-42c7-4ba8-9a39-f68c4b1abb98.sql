CREATE TABLE public.user_kyc (user_id uuid PRIMARY KEY REFERENCES public.profiles(id), first_successful_deposit uuid NOT NULL REFERENCES public.transactions(id), kyc_unlocked boolean NOT NULL DEFAULT true, kyc_status text NOT NULL DEFAULT 'not_verified' CHECK (kyc_status IN ('not_verified','pending','verified','rejected')), verified_at timestamptz, unlocked_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.user_kyc TO authenticated;
GRANT ALL ON public.user_kyc TO service_role;
ALTER TABLE public.user_kyc ENABLE ROW LEVEL SECURITY;
CREATE POLICY kyc_account_read ON public.user_kyc FOR SELECT TO authenticated USING (user_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TABLE public.kyc_uploads (id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES public.profiles(id), path text NOT NULL UNIQUE, mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')), byte_size integer NOT NULL CHECK(byte_size > 0 AND byte_size <= 4194304), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.kyc_uploads TO authenticated;
GRANT ALL ON public.kyc_uploads TO service_role;
ALTER TABLE public.kyc_uploads ENABLE ROW LEVEL SECURITY;
CREATE POLICY kyc_upload_read ON public.kyc_uploads FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TABLE public.kyc_applications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id), document_type text NOT NULL CHECK(document_type IN ('national_id','passport','driving_licence')), document_number text NOT NULL CHECK(length(document_number) BETWEEN 3 AND 80), front_upload_id uuid NOT NULL UNIQUE REFERENCES public.kyc_uploads(id), back_upload_id uuid UNIQUE REFERENCES public.kyc_uploads(id), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','rejected')), rejection_reason text, submitted_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, reviewed_by uuid, CONSTRAINT kyc_required_back CHECK((document_type='passport' AND back_upload_id IS NULL) OR (document_type<>'passport' AND back_upload_id IS NOT NULL)), CONSTRAINT kyc_distinct_images CHECK(front_upload_id IS DISTINCT FROM back_upload_id));
GRANT SELECT ON public.kyc_applications TO authenticated;
GRANT ALL ON public.kyc_applications TO service_role;
ALTER TABLE public.kyc_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY kyc_application_read ON public.kyc_applications FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE UNIQUE INDEX kyc_single_open_application ON public.kyc_applications(user_id) WHERE status IN ('pending','verified');
CREATE INDEX kyc_application_submitted ON public.kyc_applications(submitted_at DESC);
CREATE OR REPLACE FUNCTION public.unlock_kyc_for_transaction(_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 INSERT INTO public.user_kyc(user_id,first_successful_deposit)
 SELECT t.user_id,t.id FROM public.transactions t WHERE t.id=_id AND t.type='deposit' AND t.status='successful' AND t.amount>0 AND t.provider IN ('ABLINER','SONICPESA','TRIVAPESA') AND EXISTS(SELECT 1 FROM public.payment_records p WHERE p.transaction_id=t.id AND p.verified AND p.provider=t.provider)
 ON CONFLICT(user_id) DO NOTHING;
$$;
REVOKE ALL ON FUNCTION public.unlock_kyc_for_transaction(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_kyc_for_transaction(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.trg_kyc_deposit_unlock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM public.unlock_kyc_for_transaction(NEW.id); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.trg_kyc_deposit_unlock() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.trg_kyc_deposit_unlock() TO service_role;
CREATE TRIGGER kyc_deposit_unlock AFTER INSERT OR UPDATE OF status ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.trg_kyc_deposit_unlock();
CREATE OR REPLACE FUNCTION public.trg_kyc_payment_unlock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NEW.verified THEN PERFORM public.unlock_kyc_for_transaction(NEW.transaction_id); END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.trg_kyc_payment_unlock() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.trg_kyc_payment_unlock() TO service_role;
CREATE TRIGGER kyc_payment_unlock AFTER INSERT OR UPDATE OF verified ON public.payment_records FOR EACH ROW EXECUTE FUNCTION public.trg_kyc_payment_unlock();
INSERT INTO public.user_kyc(user_id,first_successful_deposit,unlocked_at)
SELECT DISTINCT ON(t.user_id) t.user_id,t.id,t.updated_at FROM public.transactions t WHERE t.type='deposit' AND t.status='successful' AND t.amount>0 AND t.provider IN('ABLINER','SONICPESA','TRIVAPESA') AND EXISTS(SELECT 1 FROM public.payment_records p WHERE p.transaction_id=t.id AND p.verified AND p.provider=t.provider) ORDER BY t.user_id,t.created_at,t.id ON CONFLICT(user_id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.submit_kyc_application(_user_id uuid,_document_type text,_document_number text,_front uuid,_back uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE k public.user_kyc; a uuid;
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Service only'; END IF;
 SELECT * INTO k FROM public.user_kyc WHERE user_id=_user_id AND kyc_unlocked FOR UPDATE;
 IF k.user_id IS NULL THEN RAISE EXCEPTION 'KYC haijafunguliwa'; END IF;
 IF k.kyc_status IN ('pending','verified') THEN RAISE EXCEPTION 'Ombi lipo tayari'; END IF;
 IF _document_type NOT IN ('national_id','passport','driving_licence') OR _document_type IS NULL OR _document_number IS NULL OR length(trim(_document_number)) NOT BETWEEN 3 AND 80 THEN RAISE EXCEPTION 'Taarifa za kitambulisho si sahihi'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.kyc_uploads WHERE id=_front AND user_id=_user_id) OR (_back IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.kyc_uploads WHERE id=_back AND user_id=_user_id)) THEN RAISE EXCEPTION 'Nyaraka hazikubaliki'; END IF;
 INSERT INTO public.kyc_applications(user_id,document_type,document_number,front_upload_id,back_upload_id) VALUES(_user_id,_document_type,trim(_document_number),_front,_back) RETURNING id INTO a;
 UPDATE public.user_kyc SET kyc_status='pending' WHERE user_id=_user_id;
 INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,details) VALUES(_user_id,'kyc_submitted','kyc_applications',a::text,'{}');
 RETURN a;
END $$;
REVOKE ALL ON FUNCTION public.submit_kyc_application(uuid,text,text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_kyc_application(uuid,text,text,uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.admin_review_kyc(_application_id uuid,_approve boolean,_reason text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.kyc_applications; k public.user_kyc; newstatus text;
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Admin pekee'; END IF;
 SELECT * INTO a FROM public.kyc_applications WHERE id=_application_id;
 IF a.id IS NULL THEN RAISE EXCEPTION 'Ombi halipo'; END IF;
 SELECT * INTO k FROM public.user_kyc WHERE user_id=a.user_id FOR UPDATE;
 SELECT * INTO a FROM public.kyc_applications WHERE id=_application_id FOR UPDATE;
 IF a.status<>'pending' OR k.kyc_status<>'pending' THEN RAISE EXCEPTION 'Ombi limekaguliwa tayari'; END IF;
 IF _approve IS NULL THEN RAISE EXCEPTION 'Chagua uamuzi'; END IF;
 IF NOT _approve AND (_reason IS NULL OR length(trim(_reason)) NOT BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Weka sababu ya kukataa'; END IF;
 newstatus:=CASE WHEN _approve THEN 'verified' ELSE 'rejected' END;
 UPDATE public.kyc_applications SET status=newstatus,rejection_reason=CASE WHEN _approve THEN NULL ELSE trim(_reason) END,reviewed_at=now(),reviewed_by=auth.uid() WHERE id=a.id;
 UPDATE public.user_kyc SET kyc_status=newstatus,verified_at=CASE WHEN _approve THEN now() ELSE NULL END WHERE user_id=a.user_id;
 INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,details) VALUES(auth.uid(),'kyc_'||newstatus,'kyc_applications',a.id::text,jsonb_build_object('status',newstatus));
END $$;
REVOKE ALL ON FUNCTION public.admin_review_kyc(uuid,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_review_kyc(uuid,boolean,text) TO authenticated,service_role;
CREATE POLICY kyc_private_document_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='kyc-documents' AND EXISTS(SELECT 1 FROM public.kyc_uploads u JOIN public.user_kyc k ON k.user_id=u.user_id WHERE u.path=name AND k.kyc_unlocked AND (u.user_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE TABLE public.admin_revenue_baseline (id integer PRIMARY KEY DEFAULT 1 CHECK(id=1),baseline_stakes numeric NOT NULL DEFAULT 0,baseline_payouts numeric NOT NULL DEFAULT 0,started_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.admin_revenue_baseline TO authenticated;
GRANT ALL ON public.admin_revenue_baseline TO service_role;
ALTER TABLE public.admin_revenue_baseline ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin revenue baseline read" ON public.admin_revenue_baseline FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
INSERT INTO public.admin_revenue_baseline(id,baseline_stakes,baseline_payouts) VALUES(1,0,0);
CREATE OR REPLACE FUNCTION public.admin_revenue_report() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.admin_revenue_baseline; stakes numeric; payouts numeric;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
 SELECT * INTO b FROM public.admin_revenue_baseline WHERE id=1;
 SELECT coalesce(sum(stake),0),coalesce(sum(payout),0) INTO stakes,payouts FROM public.bets;
 RETURN jsonb_build_object('revenue',(stakes-b.baseline_stakes)-(payouts-b.baseline_payouts),'started_at',b.started_at);
END $$;
REVOKE ALL ON FUNCTION public.admin_revenue_report() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_revenue_report() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.trivapesa_settle_deposit(_ref text,_paid boolean,_amount numeric,_currency text,_provider_ref text,_payload jsonb) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.transactions; cur text; nb numeric; rid uuid;
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Service only'; END IF;
 SELECT * INTO t FROM public.transactions WHERE reference = _ref AND provider = 'TRIVAPESA' AND type = 'deposit' FOR UPDATE;
 IF t.id IS NULL THEN RETURN 'not_found'; END IF;
 IF t.status <> 'pending' THEN RETURN 'already_' || t.status; END IF;
 IF NOT _paid THEN UPDATE public.transactions SET status = 'failed', updated_at = now() WHERE id = t.id; RETURN 'failed'; END IF;
 SELECT currency INTO cur FROM public.wallets WHERE user_id = t.user_id;
 IF _amount IS DISTINCT FROM t.amount OR _currency IS DISTINCT FROM cur THEN RAISE EXCEPTION 'Payment amount or currency mismatch'; END IF;
 IF nullif(_provider_ref,'') IS NULL THEN RAISE EXCEPTION 'Missing payment reference'; END IF;
 INSERT INTO public.payment_records(transaction_id, provider, provider_ref, payload, verified) VALUES (t.id, 'TRIVAPESA', 'triva-' || _provider_ref, _payload, true) ON CONFLICT (provider_ref) DO NOTHING RETURNING id INTO rid;
 IF rid IS NULL THEN RAISE EXCEPTION 'Payment reference already consumed'; END IF;
 UPDATE public.wallets SET balance = balance + t.amount, updated_at = now() WHERE user_id = t.user_id RETURNING balance INTO nb;
 IF nb IS NULL THEN RAISE EXCEPTION 'Wallet missing'; END IF;
 UPDATE public.transactions SET status = 'successful', balance_after = nb, updated_at = now() WHERE id = t.id;
 RETURN 'credited';
END $$;
REVOKE ALL ON FUNCTION public.trivapesa_settle_deposit(text,boolean,numeric,text,text,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trivapesa_settle_deposit(text,boolean,numeric,text,text,jsonb) TO service_role;