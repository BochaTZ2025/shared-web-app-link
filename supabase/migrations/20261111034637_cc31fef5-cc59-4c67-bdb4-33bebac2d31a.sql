CREATE OR REPLACE FUNCTION public.agent_deposit_rate(_confirmed_at timestamptz) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE WHEN _confirmed_at >= timestamptz '2026-11-11 00:00:00+03' THEN 20::numeric ELSE NULL::numeric END $$;
REVOKE ALL ON FUNCTION public.agent_deposit_rate(timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.agent_deposit_rate(timestamptz) TO service_role;
ALTER TABLE public.agents ALTER COLUMN commission_pct SET DEFAULT 20;
INSERT INTO public.commission_audit_logs(action,entity,entity_id,details) SELECT 'commission_rate_policy','agents',user_id::text,jsonb_build_object('previous_rate',commission_pct,'new_rate',20,'effective_at','2026-11-11T00:00:00+03:00') FROM public.agents WHERE commission_pct<>20;
UPDATE public.agents SET commission_pct=20,updated_at=now() WHERE commission_pct<>20;
CREATE OR REPLACE FUNCTION public.admin_upsert_agent(_user_id uuid,_promo_code text,_commission_pct numeric,_status text DEFAULT 'active') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user_id) THEN RAISE EXCEPTION 'User haipo'; END IF;
IF _status NOT IN('active','suspended') THEN RAISE EXCEPTION 'Status batili'; END IF;
IF _commission_pct IS DISTINCT FROM 20::numeric THEN RAISE EXCEPTION 'Kamisheni ya wakala ni 20%%'; END IF;
INSERT INTO public.agents(user_id,promo_code,commission_pct,status,created_by,updated_at) VALUES(_user_id,upper(trim(_promo_code)),20,_status,auth.uid(),now()) ON CONFLICT(user_id) DO UPDATE SET promo_code=excluded.promo_code,commission_pct=20,status=excluded.status,updated_at=now();
INSERT INTO public.commission_audit_logs(actor_id,action,entity,entity_id,details) VALUES(auth.uid(),'upsert_agent','agents',_user_id::text,jsonb_build_object('promo_code',upper(trim(_promo_code)),'commission_pct',20,'status',_status)); END $$;
CREATE OR REPLACE FUNCTION public.trg_deposit_commission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ra public.referral_attributions; ag public.agents; confirmed_at timestamptz;
BEGIN
IF NEW.type<>'deposit' THEN RETURN NEW; END IF;
IF NEW.status IN('failed','reversed') THEN UPDATE public.agent_commissions SET status='rejected',note='Deposit failed or reversed' WHERE transaction_id=NEW.id AND status<>'paid'; RETURN NEW; END IF;
IF NEW.status<>'successful' OR NEW.amount<=0 THEN RETURN NEW; END IF;
IF TG_OP='UPDATE' THEN IF OLD.status='successful' THEN RETURN NEW; END IF; END IF;
SELECT * INTO ra FROM public.referral_attributions WHERE user_id=NEW.user_id FOR UPDATE;
IF ra.user_id IS NULL THEN RETURN NEW; END IF;
SELECT greatest(NEW.created_at,min(p.created_at)) INTO confirmed_at FROM public.payment_records p WHERE p.transaction_id=NEW.id AND p.verified AND p.provider=NEW.provider HAVING count(*)>0;
IF public.agent_deposit_rate(confirmed_at)=20 THEN
 UPDATE public.referral_attributions SET first_successful_deposit_id=coalesce(first_successful_deposit_id,NEW.id) WHERE user_id=NEW.user_id;
 SELECT * INTO ag FROM public.agents WHERE user_id=ra.agent_id AND status='active';
 IF ag.user_id IS NULL OR ag.user_id=NEW.user_id THEN RETURN NEW; END IF;
 INSERT INTO public.agent_commissions(agent_id,user_id,transaction_id,deposit_amount,commission_pct,amount,created_at) VALUES(ag.user_id,NEW.user_id,NEW.id,NEW.amount,20,round(NEW.amount*20/100,2),confirmed_at) ON CONFLICT(transaction_id) DO NOTHING;
 RETURN NEW;
END IF;
-- Preserve the previous first-deposit policy strictly before the effective date.
IF NEW.updated_at >= timestamptz '2026-11-11 00:00:00+03' THEN RETURN NEW; END IF;
IF ra.first_successful_deposit_id IS NOT NULL THEN RETURN NEW; END IF;
IF EXISTS(SELECT 1 FROM public.transactions t WHERE t.user_id=NEW.user_id AND t.type='deposit' AND t.status='successful' AND t.id<>NEW.id) OR EXISTS(SELECT 1 FROM public.agent_commissions c WHERE c.user_id=NEW.user_id) THEN
 UPDATE public.referral_attributions SET first_successful_deposit_id=coalesce((SELECT t.id FROM public.transactions t WHERE t.user_id=NEW.user_id AND t.type='deposit' AND t.status='successful' AND t.id<>NEW.id ORDER BY t.created_at,t.id LIMIT 1),(SELECT c.transaction_id FROM public.agent_commissions c WHERE c.user_id=NEW.user_id ORDER BY c.created_at,c.id LIMIT 1)) WHERE user_id=NEW.user_id; RETURN NEW;
END IF;
UPDATE public.referral_attributions SET first_successful_deposit_id=NEW.id WHERE user_id=NEW.user_id;
SELECT * INTO ag FROM public.agents WHERE user_id=ra.agent_id AND status='active'; IF ag.user_id IS NULL OR ag.user_id=NEW.user_id THEN RETURN NEW; END IF;
INSERT INTO public.agent_commissions(agent_id,user_id,transaction_id,deposit_amount,commission_pct,amount) VALUES(ag.user_id,NEW.user_id,NEW.id,NEW.amount,ag.commission_pct,round(NEW.amount*ag.commission_pct/100,2)) ON CONFLICT(transaction_id) DO NOTHING; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.trg_deposit_commission() FROM PUBLIC,anon,authenticated;
COMMENT ON COLUMN public.referral_attributions.first_successful_deposit_id IS 'Permanent historical first-deposit marker; from 2026-11-11 Tanzania time each verified referred deposit earns 20%, deduplicated by transaction.';
INSERT INTO public.agent_commissions(agent_id,user_id,transaction_id,deposit_amount,commission_pct,amount,created_at)
SELECT r.agent_id,t.user_id,t.id,t.amount,20,round(t.amount*20/100,2),greatest(t.created_at,p.confirmed_at)
FROM public.transactions t JOIN public.referral_attributions r ON r.user_id=t.user_id JOIN public.agents a ON a.user_id=r.agent_id AND a.status='active'
JOIN LATERAL(SELECT min(pr.created_at) confirmed_at FROM public.payment_records pr WHERE pr.transaction_id=t.id AND pr.verified AND pr.provider=t.provider) p ON p.confirmed_at IS NOT NULL
WHERE t.type='deposit' AND t.status='successful' AND t.amount>0 AND a.user_id<>t.user_id AND public.agent_deposit_rate(greatest(t.created_at,p.confirmed_at))=20
ON CONFLICT(transaction_id) DO NOTHING;