CREATE OR REPLACE FUNCTION public.trg_deposit_commission()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ra public.referral_attributions; ag public.agents; confirmed_at timestamptz;
BEGIN
IF NEW.type<>'deposit' THEN RETURN NEW; END IF;
IF NEW.status IN('failed','reversed') THEN UPDATE public.agent_commissions SET status='rejected',note='Deposit failed or reversed' WHERE transaction_id=NEW.id AND status<>'paid'; RETURN NEW; END IF;
IF NEW.status<>'successful' OR NEW.amount<=0 THEN RETURN NEW; END IF;
IF TG_OP='UPDATE' THEN IF OLD.status='successful' THEN RETURN NEW; END IF; END IF;
SELECT * INTO ra FROM public.referral_attributions WHERE user_id=NEW.user_id FOR UPDATE;
IF ra.user_id IS NULL THEN RETURN NEW; END IF;
-- First successful deposit only: any earlier deposit or commission means no new commission.
IF ra.first_successful_deposit_id IS NOT NULL AND ra.first_successful_deposit_id<>NEW.id THEN RETURN NEW; END IF;
IF EXISTS(SELECT 1 FROM public.transactions t WHERE t.user_id=NEW.user_id AND t.type='deposit' AND t.status='successful' AND t.id<>NEW.id) OR EXISTS(SELECT 1 FROM public.agent_commissions c WHERE c.user_id=NEW.user_id) THEN
 UPDATE public.referral_attributions SET first_successful_deposit_id=coalesce(first_successful_deposit_id,(SELECT t.id FROM public.transactions t WHERE t.user_id=NEW.user_id AND t.type='deposit' AND t.status='successful' AND t.id<>NEW.id ORDER BY t.created_at,t.id LIMIT 1),(SELECT c.transaction_id FROM public.agent_commissions c WHERE c.user_id=NEW.user_id ORDER BY c.created_at,c.id LIMIT 1)) WHERE user_id=NEW.user_id;
 RETURN NEW;
END IF;
UPDATE public.referral_attributions SET first_successful_deposit_id=NEW.id WHERE user_id=NEW.user_id;
SELECT * INTO ag FROM public.agents WHERE user_id=ra.agent_id AND status='active';
IF ag.user_id IS NULL OR ag.user_id=NEW.user_id THEN RETURN NEW; END IF;
SELECT greatest(NEW.created_at,min(p.created_at)) INTO confirmed_at FROM public.payment_records p WHERE p.transaction_id=NEW.id AND p.verified AND p.provider=NEW.provider HAVING count(*)>0;
IF public.agent_deposit_rate(confirmed_at)=20 THEN
 INSERT INTO public.agent_commissions(agent_id,user_id,transaction_id,deposit_amount,commission_pct,amount,created_at) VALUES(ag.user_id,NEW.user_id,NEW.id,NEW.amount,20,round(NEW.amount*20/100,2),confirmed_at) ON CONFLICT(transaction_id) DO NOTHING;
ELSE
 INSERT INTO public.agent_commissions(agent_id,user_id,transaction_id,deposit_amount,commission_pct,amount) VALUES(ag.user_id,NEW.user_id,NEW.id,NEW.amount,ag.commission_pct,round(NEW.amount*ag.commission_pct/100,2)) ON CONFLICT(transaction_id) DO NOTHING;
END IF;
RETURN NEW;
END $function$;