CREATE TABLE public.sms_settings (id integer PRIMARY KEY DEFAULT 1, sender_id text NOT NULL DEFAULT 'Bongobet Tz', deposit_enabled boolean NOT NULL DEFAULT true, withdrawal_enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,UPDATE ON public.sms_settings TO authenticated;
GRANT ALL ON public.sms_settings TO service_role;
ALTER TABLE public.sms_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads SMS settings" ON public.sms_settings FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admin updates SMS settings" ON public.sms_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
INSERT INTO public.sms_settings(id) VALUES(1);
CREATE TABLE public.sms_outbox (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_key text NOT NULL UNIQUE, user_id uuid NOT NULL, transaction_id uuid, kind text NOT NULL, recipient text NOT NULL, sender_id text NOT NULL, message text NOT NULL, status text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0, claim_token uuid, claimed_at timestamptz, provider_uid text, last_error text, created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.sms_outbox TO authenticated;
GRANT ALL ON public.sms_outbox TO service_role;
ALTER TABLE public.sms_outbox ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads SMS history" ON public.sms_outbox FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX sms_outbox_pending_idx ON public.sms_outbox(status,created_at);
CREATE INDEX sms_outbox_transaction_idx ON public.sms_outbox(transaction_id);
CREATE OR REPLACE FUNCTION public.sms_validate_row() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_TABLE_NAME='sms_settings' THEN
  IF NEW.id<>1 OR NEW.sender_id IS DISTINCT FROM 'Bongobet Tz' THEN RAISE EXCEPTION 'Invalid SMS sender'; END IF;
 ELSE
  IF NEW.kind NOT IN ('manual','deposit','withdrawal_requested','withdrawal_completed','agent_withdrawal') OR NEW.status NOT IN ('pending','sending','accepted','sent','delivered','failed','uncertain') OR NEW.recipient !~ '^\+(255|256)[0-9]{9}$' OR length(NEW.message) NOT BETWEEN 1 AND 1000 OR NEW.sender_id IS DISTINCT FROM 'Bongobet Tz' THEN RAISE EXCEPTION 'Invalid SMS record'; END IF;
  IF TG_OP='UPDATE' AND (NEW.event_key,NEW.user_id,NEW.transaction_id,NEW.kind,NEW.recipient,NEW.sender_id,NEW.message,NEW.created_by) IS DISTINCT FROM (OLD.event_key,OLD.user_id,OLD.transaction_id,OLD.kind,OLD.recipient,OLD.sender_id,OLD.message,OLD.created_by) THEN RAISE EXCEPTION 'SMS content is immutable'; END IF;
 END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER sms_settings_validate BEFORE INSERT OR UPDATE ON public.sms_settings FOR EACH ROW EXECUTE FUNCTION public.sms_validate_row();
CREATE TRIGGER sms_outbox_validate BEFORE INSERT OR UPDATE ON public.sms_outbox FOR EACH ROW EXECUTE FUNCTION public.sms_validate_row();
REVOKE ALL ON FUNCTION public.sms_validate_row() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sms_validate_row() TO service_role;
CREATE OR REPLACE FUNCTION public.enqueue_payment_sms(_tx_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.transactions; w public.withdrawals; cfg public.sms_settings; p public.profiles; phone text; k text; msg text; cur text; amt text;
BEGIN
 SELECT * INTO t FROM public.transactions WHERE id=_tx_id;
 IF t.id IS NULL THEN RETURN; END IF;
 SELECT * INTO cfg FROM public.sms_settings WHERE id=1;
 SELECT * INTO p FROM public.profiles WHERE id=t.user_id;
 IF p.id IS NULL OR p.country NOT IN ('TZ','UG') THEN RETURN; END IF;
 phone:=regexp_replace(coalesce(p.phone,t.phone,''),'[^0-9]','','g');
 IF left(phone,1)='0' AND length(phone)=10 THEN phone:=(CASE p.country WHEN 'UG' THEN '256' ELSE '255' END)||substr(phone,2); END IF;
 IF length(phone)=9 THEN phone:=(CASE p.country WHEN 'UG' THEN '256' ELSE '255' END)||phone; END IF;
 IF phone !~ '^(255|256)[0-9]{9}$' OR left(phone,3) IS DISTINCT FROM (CASE p.country WHEN 'UG' THEN '256' ELSE '255' END) THEN RETURN; END IF;
 cur:=CASE p.country WHEN 'UG' THEN 'UGX' ELSE 'TZS' END; amt:=to_char(abs(t.amount),'FM999999999999990.00');
 IF t.type='deposit' THEN
  IF NOT cfg.deposit_enabled OR t.status<>'successful' OR t.provider NOT IN ('SONICPESA','ABLINER','TRIVAPESA') OR NOT EXISTS(SELECT 1 FROM public.payment_records r WHERE r.transaction_id=t.id AND r.verified AND r.provider=t.provider) THEN RETURN; END IF;
  k:='deposit'; msg:='Malipo yako ya '||cur||' '||amt||' yamekamilika kwenda Bongobet. Kumbukumbu: '||t.reference||'.';
 ELSIF t.type='withdrawal' THEN
  IF NOT cfg.withdrawal_enabled THEN RETURN; END IF;
  SELECT * INTO w FROM public.withdrawals WHERE transaction_id=t.id;
  IF w.id IS NULL THEN RETURN; END IF;
  IF w.status='successful' AND t.status='successful' THEN
   IF EXISTS(SELECT 1 FROM public.payment_records r WHERE r.transaction_id=t.id AND r.verified AND r.provider IN ('SONICPESA','ABLINER','TRIVAPESA')) THEN
    k:='withdrawal_completed'; msg:='Malipo ya kutoa '||cur||' '||amt||' kutoka Bongobet yamethibitishwa kukamilika. Kumbukumbu: '||t.reference||'.';
   ELSIF EXISTS(SELECT 1 FROM public.agents a WHERE a.user_id=t.user_id) THEN
    k:='agent_withdrawal'; msg:='Ombi la kutoa '||cur||' '||amt||' limekamilika kwenye akaunti yako ya Bongobet. Hii si uthibitisho wa fedha kufika simu. Kumbukumbu: '||t.reference||'.';
   ELSE RETURN; END IF;
  ELSIF w.status IN ('pending','approved','processing','investigating') AND t.status='pending' THEN
   k:='withdrawal_requested'; msg:='Ombi lako la kutoa '||cur||' '||amt||' kutoka Bongobet limepokelewa; malipo bado yanasubiri. Kumbukumbu: '||t.reference||'.';
  ELSE RETURN; END IF;
 ELSE RETURN; END IF;
 INSERT INTO public.sms_outbox(event_key,user_id,transaction_id,kind,recipient,sender_id,message) VALUES(k||':'||t.id,t.user_id,t.id,k,'+'||phone,cfg.sender_id,msg) ON CONFLICT(event_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_payment_sms(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_payment_sms(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.sms_payment_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_TABLE_NAME='transactions' THEN PERFORM public.enqueue_payment_sms(NEW.id);
 ELSE PERFORM public.enqueue_payment_sms(NEW.transaction_id); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.sms_payment_event() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sms_payment_event() TO service_role;
CREATE TRIGGER sms_transaction_event AFTER INSERT OR UPDATE OF status ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.sms_payment_event();
CREATE TRIGGER sms_withdrawal_event AFTER INSERT OR UPDATE OF status ON public.withdrawals FOR EACH ROW EXECUTE FUNCTION public.sms_payment_event();
CREATE TRIGGER sms_payment_record_event AFTER INSERT OR UPDATE OF verified ON public.payment_records FOR EACH ROW EXECUTE FUNCTION public.sms_payment_event();
CREATE OR REPLACE FUNCTION public.admin_queue_sms(_user_ids uuid[],_message text,_request_id uuid) RETURNS SETOF uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; cfg public.sms_settings; phone text; key text; existing public.sms_outbox;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Admin pekee'; END IF;
 IF coalesce(cardinality(_user_ids),0) NOT BETWEEN 1 AND 100 OR _request_id IS NULL OR _message IS NULL OR length(btrim(_message)) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Chagua wateja 1 hadi 100 na ujumbe sahihi'; END IF;
 SELECT * INTO cfg FROM public.sms_settings WHERE id=1;
 FOR p IN SELECT * FROM public.profiles WHERE id=ANY(_user_ids) LOOP
  IF p.status<>'active' OR p.country NOT IN ('TZ','UG') OR EXISTS(SELECT 1 FROM public.rg_limits r WHERE r.user_id=p.id AND r.self_excluded_until>now()) THEN RAISE EXCEPTION 'Mteja haruhusiwi kupokea taarifa hii'; END IF;
  phone:=regexp_replace(coalesce(p.phone,''),'[^0-9]','','g');
  IF left(phone,1)='0' AND length(phone)=10 THEN phone:=(CASE p.country WHEN 'UG' THEN '256' ELSE '255' END)||substr(phone,2); END IF;
  IF length(phone)=9 THEN phone:=(CASE p.country WHEN 'UG' THEN '256' ELSE '255' END)||phone; END IF;
  IF phone !~ '^(255|256)[0-9]{9}$' OR left(phone,3) IS DISTINCT FROM (CASE p.country WHEN 'UG' THEN '256' ELSE '255' END) THEN RAISE EXCEPTION 'Namba ya mteja si sahihi'; END IF;
  key:='manual:'||_request_id||':'||p.id;
  SELECT * INTO existing FROM public.sms_outbox WHERE event_key=key;
  IF existing.id IS NOT NULL AND existing.message IS DISTINCT FROM btrim(_message) THEN RAISE EXCEPTION 'Ombi hili tayari limetumika'; END IF;
  RETURN QUERY INSERT INTO public.sms_outbox(event_key,user_id,kind,recipient,sender_id,message,created_by) VALUES(key,p.id,'manual','+'||phone,cfg.sender_id,btrim(_message),auth.uid()) ON CONFLICT(event_key) DO UPDATE SET updated_at=public.sms_outbox.updated_at RETURNING id;
 END LOOP;
 IF (SELECT count(DISTINCT x) FROM unnest(_user_ids) x)<>(SELECT count(*) FROM public.profiles WHERE id=ANY(_user_ids)) THEN RAISE EXCEPTION 'Mteja hajapatikana'; END IF;
 PERFORM public.log_audit('sms_manual_queue','sms_outbox',_request_id::text,jsonb_build_object('recipients',cardinality(_user_ids)));
END $$;
REVOKE ALL ON FUNCTION public.admin_queue_sms(uuid[],text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_queue_sms(uuid[],text,uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.sms_claim(_ids uuid[]) RETURNS SETOF public.sms_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' OR coalesce(cardinality(_ids),0)>100 THEN RAISE EXCEPTION 'Not authorized'; END IF;
 RETURN QUERY WITH chosen AS(SELECT id FROM public.sms_outbox WHERE id=ANY(_ids) AND status IN ('pending','failed') ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 100)
 UPDATE public.sms_outbox o SET status='sending',claim_token=gen_random_uuid(),claimed_at=now(),attempts=attempts+1,last_error=NULL FROM chosen WHERE o.id=chosen.id RETURNING o.*;
END $$;
REVOKE ALL ON FUNCTION public.sms_claim(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sms_claim(uuid[]) TO service_role;