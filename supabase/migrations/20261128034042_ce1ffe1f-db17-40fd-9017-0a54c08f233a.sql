DROP FUNCTION public.admin_queue_sms(uuid[],text,uuid);
CREATE FUNCTION public.admin_queue_sms(_user_ids uuid[],_message text,_request_id uuid,_actor_id uuid) RETURNS SETOF uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; cfg public.sms_settings; phone text; event_id text; existing public.sms_outbox;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' OR _actor_id IS NULL OR NOT public.has_role(_actor_id,'admin') THEN RAISE EXCEPTION 'Admin pekee'; END IF;
 IF coalesce(cardinality(_user_ids),0) NOT BETWEEN 1 AND 100 OR _request_id IS NULL OR _message IS NULL OR length(btrim(_message)) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Chagua wateja 1 hadi 100 na ujumbe sahihi'; END IF;
 SELECT * INTO cfg FROM public.sms_settings WHERE id=1;
 FOR p IN SELECT * FROM public.profiles WHERE id=ANY(_user_ids) LOOP
  IF p.status<>'active' OR p.country NOT IN ('TZ','UG') OR EXISTS(SELECT 1 FROM public.rg_limits r WHERE r.user_id=p.id AND r.self_excluded_until>now()) THEN RAISE EXCEPTION 'Mteja haruhusiwi kupokea taarifa hii'; END IF;
  phone:=regexp_replace(coalesce(p.phone,''),'[^0-9]','','g');
  IF left(phone,1)='0' AND length(phone)=10 THEN phone:=(CASE p.country WHEN 'UG' THEN '256' ELSE '255' END)||substr(phone,2); END IF;
  IF length(phone)=9 THEN phone:=(CASE p.country WHEN 'UG' THEN '256' ELSE '255' END)||phone; END IF;
  IF phone !~ '^(255|256)[0-9]{9}$' OR left(phone,3) IS DISTINCT FROM (CASE p.country WHEN 'UG' THEN '256' ELSE '255' END) THEN RAISE EXCEPTION 'Namba ya mteja si sahihi'; END IF;
  event_id:='manual:'||_request_id||':'||p.id;
  SELECT * INTO existing FROM public.sms_outbox WHERE event_key=event_id;
  IF existing.id IS NOT NULL AND existing.message IS DISTINCT FROM btrim(_message) THEN RAISE EXCEPTION 'Ombi hili tayari limetumika'; END IF;
  RETURN QUERY INSERT INTO public.sms_outbox(event_key,user_id,kind,recipient,sender_id,message,created_by) VALUES(event_id,p.id,'manual','+'||phone,cfg.sender_id,btrim(_message),_actor_id) ON CONFLICT(event_key) DO UPDATE SET updated_at=public.sms_outbox.updated_at RETURNING id;
 END LOOP;
 IF (SELECT count(DISTINCT x) FROM unnest(_user_ids) x)<>(SELECT count(*) FROM public.profiles WHERE id=ANY(_user_ids)) THEN RAISE EXCEPTION 'Mteja hajapatikana'; END IF;
 INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,details) VALUES(_actor_id,'sms_manual_queue','sms_outbox',_request_id::text,jsonb_build_object('recipients',cardinality(_user_ids)));
END $$;
REVOKE ALL ON FUNCTION public.admin_queue_sms(uuid[],text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_queue_sms(uuid[],text,uuid,uuid) TO service_role;