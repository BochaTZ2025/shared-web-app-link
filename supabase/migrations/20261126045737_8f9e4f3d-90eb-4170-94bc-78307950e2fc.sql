DO $$
DECLARE reset_count bigint; reset_total numeric;
BEGIN
 IF position('excluded_from_deposit_report' in pg_get_functiondef('public.admin_stats()'::regprocedure)) = 0 THEN
  RAISE EXCEPTION 'Deposit reporting exclusion is missing; reset aborted';
 END IF;
 SELECT count(*),coalesce(sum(amount),0) INTO reset_count,reset_total FROM public.transactions WHERE type='deposit' AND status='successful' AND excluded_from_deposit_report=false;
 UPDATE public.transactions SET excluded_from_deposit_report=true WHERE type='deposit' AND status='successful' AND excluded_from_deposit_report=false;
 INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,details) VALUES(NULL,'admin_deposit_reporting_restart','admin_reports','1',jsonb_build_object('source','owner_requested_restart','deposit_count',reset_count,'excluded_total',reset_total,'preserves_wallets',true,'preserves_history',true,'preserves_commissions',true,'preserves_revenue',true));
END $$;