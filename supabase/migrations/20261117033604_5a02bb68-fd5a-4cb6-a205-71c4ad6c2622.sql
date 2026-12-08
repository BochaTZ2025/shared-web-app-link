ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS excluded_from_deposit_report boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.transactions.excluded_from_deposit_report IS 'Reporting-only exclusion; never affects wallets, payments, KYC or commissions.';
DO $$
DECLARE definition text; old_expression text := '(select coalesce(sum(amount),0) from public.transactions where type=''deposit'' and status=''successful'')'; new_expression text := '(select coalesce(sum(amount),0) from public.transactions where type=''deposit'' and status=''successful'' and excluded_from_deposit_report=false)';
BEGIN
 definition := pg_get_functiondef('public.admin_stats()'::regprocedure);
 IF position(new_expression in definition)=0 THEN
  IF position(old_expression in definition)=0 THEN RAISE EXCEPTION 'Deposit expression missing; reset aborted'; END IF;
  EXECUTE replace(definition,old_expression,new_expression);
 END IF;
END $$;
UPDATE public.transactions SET excluded_from_deposit_report=true WHERE type='deposit' AND status='successful' AND excluded_from_deposit_report=false;
INSERT INTO public.admin_revenue_baseline(id,baseline_stakes,baseline_payouts,started_at)
SELECT 1,coalesce(sum(stake),0),coalesce(sum(payout),0),now() FROM public.bets
ON CONFLICT(id) DO UPDATE SET baseline_stakes=excluded.baseline_stakes,baseline_payouts=excluded.baseline_payouts,started_at=excluded.started_at;
INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,details) VALUES(NULL,'admin_reporting_restart','admin_reports','1',jsonb_build_object('source','owner_requested_restart','preserves_wallets',true,'preserves_history',true));