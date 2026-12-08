ALTER TABLE public.referral_attributions ADD COLUMN first_successful_deposit_id uuid REFERENCES public.transactions(id);
COMMENT ON COLUMN public.referral_attributions.first_successful_deposit_id IS 'Permanent first successful deposit marker; later deposits never earn agent commission, even after reversal or agent reactivation.';
WITH first_deposits AS (
 SELECT DISTINCT ON (r.user_id) r.user_id, t.id
 FROM public.referral_attributions r JOIN public.transactions t ON t.user_id=r.user_id
 WHERE t.type='deposit' AND (t.status='successful' OR EXISTS (SELECT 1 FROM public.agent_commissions c WHERE c.transaction_id=t.id))
 ORDER BY r.user_id,t.created_at,t.id
)
UPDATE public.referral_attributions r SET first_successful_deposit_id=f.id FROM first_deposits f WHERE r.user_id=f.user_id;
CREATE OR REPLACE FUNCTION public.trg_deposit_commission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ra public.referral_attributions; ag public.agents;
BEGIN
 IF NEW.type <> 'deposit' THEN RETURN NEW; END IF;
 IF NEW.status IN ('failed','reversed') THEN
  UPDATE public.agent_commissions SET status='rejected',note='Deposit failed or reversed' WHERE transaction_id=NEW.id AND status <> 'paid';
  RETURN NEW;
 END IF;
 IF NEW.status <> 'successful' OR NEW.amount <= 0 THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF OLD.status='successful' THEN RETURN NEW; END IF; END IF;
 -- This row lock serializes concurrent first-deposit confirmations for one referred account.
 SELECT * INTO ra FROM public.referral_attributions WHERE user_id=NEW.user_id FOR UPDATE;
 IF ra.user_id IS NULL OR ra.first_successful_deposit_id IS NOT NULL THEN RETURN NEW; END IF;
 -- Existing successful deposits or previously recorded commissions consume eligibility too.
 IF EXISTS (SELECT 1 FROM public.transactions t WHERE t.user_id=NEW.user_id AND t.type='deposit' AND t.status='successful' AND t.id<>NEW.id)
    OR EXISTS (SELECT 1 FROM public.agent_commissions c WHERE c.user_id=NEW.user_id) THEN
  UPDATE public.referral_attributions SET first_successful_deposit_id=coalesce(
   (SELECT t.id FROM public.transactions t WHERE t.user_id=NEW.user_id AND t.type='deposit' AND t.status='successful' AND t.id<>NEW.id ORDER BY t.created_at,t.id LIMIT 1),
   (SELECT c.transaction_id FROM public.agent_commissions c WHERE c.user_id=NEW.user_id ORDER BY c.created_at,c.id LIMIT 1)
  ) WHERE user_id=NEW.user_id;
  RETURN NEW;
 END IF;
 UPDATE public.referral_attributions SET first_successful_deposit_id=NEW.id WHERE user_id=NEW.user_id;
 SELECT * INTO ag FROM public.agents WHERE user_id=ra.agent_id AND status='active';
 IF ag.user_id IS NULL OR ag.user_id=NEW.user_id THEN RETURN NEW; END IF;
 INSERT INTO public.agent_commissions(agent_id,user_id,transaction_id,deposit_amount,commission_pct,amount)
 VALUES(ag.user_id,NEW.user_id,NEW.id,NEW.amount,ag.commission_pct,round(NEW.amount*ag.commission_pct/100,2))
 ON CONFLICT(transaction_id) DO NOTHING;
 RETURN NEW;
END $$;