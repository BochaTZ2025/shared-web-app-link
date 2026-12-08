ALTER TABLE public.transactions ADD COLUMN excluded_from_deposit_report boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.transactions.excluded_from_deposit_report IS 'Reporting-only baseline: successful deposits existing at reset are excluded from admin total_deposits. Payment history, balances, ledger and agent commissions are unchanged.';
UPDATE public.transactions SET excluded_from_deposit_report=true WHERE type='deposit' AND status='successful';
DO $$
DECLARE definition text; old_expression text := '(select coalesce(sum(amount),0) from public.transactions where type=''deposit'' and status=''successful'')'; new_expression text := '(select coalesce(sum(amount),0) from public.transactions where type=''deposit'' and status=''successful'' and excluded_from_deposit_report=false)';
BEGIN
 definition := pg_get_functiondef('public.admin_stats()'::regprocedure);
 IF position(old_expression in definition)=0 THEN RAISE EXCEPTION 'Deposit total expression not found; report reset aborted'; END IF;
 EXECUTE replace(definition,old_expression,new_expression);
END $$;