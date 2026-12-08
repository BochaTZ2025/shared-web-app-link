CREATE OR REPLACE FUNCTION public.admin_set_agent_demo(_user_id uuid, _is_demo boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.agents WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'Only agent accounts can be marked as demo';
  END IF;
  UPDATE public.wallets SET is_demo = _is_demo, updated_at = now() WHERE user_id = _user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agent wallet not found'; END IF;
  PERFORM public.log_audit('agent_demo_' || CASE WHEN _is_demo THEN 'enabled' ELSE 'disabled' END, 'wallets', _user_id::text, jsonb_build_object('is_demo', _is_demo));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_agent_demo(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_agent_demo(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_withdrawal_action(_withdrawal_id uuid, _action text, _note text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE w public.withdrawals; ref text; demo_agent boolean := false;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT * INTO w FROM public.withdrawals WHERE id = _withdrawal_id FOR UPDATE;
  IF w.id IS NULL THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
  SELECT EXISTS (
    SELECT 1 FROM public.agents a
    JOIN public.wallets wallet ON wallet.user_id = a.user_id AND wallet.is_demo
    WHERE a.user_id = w.user_id
  ) INTO demo_agent;

  IF _action = 'investigate' THEN
    IF w.status NOT IN ('pending','failed') THEN RAISE EXCEPTION 'Cannot investigate in status %', w.status; END IF;
    UPDATE public.withdrawals SET status = 'investigating', note = _note, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now() WHERE id = w.id;
  ELSIF _action = 'approve' THEN
    IF w.status NOT IN ('pending','investigating','failed') THEN RAISE EXCEPTION 'Cannot approve in status %', w.status; END IF;
    ref := 'SWW-' || replace(gen_random_uuid()::text,'-','');
    IF demo_agent THEN
      UPDATE public.withdrawals SET status = 'successful', payout_reference = ref, last_error = NULL,
        note = 'DEMO — Agent withdrawal approved; no provider payout', reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
      WHERE id = w.id;
      UPDATE public.transactions SET status = 'successful', processed_by = auth.uid(),
        note = 'DEMO — Agent withdrawal approved; no real money sent', updated_at = now()
      WHERE id = w.transaction_id;
    ELSE
      UPDATE public.withdrawals SET status = 'approved', payout_reference = ref, last_error = NULL,
        note = coalesce(_note, note), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
      WHERE id = w.id;
    END IF;
  ELSIF _action = 'complete_agent' THEN
    IF NOT demo_agent THEN RAISE EXCEPTION 'Only marked demo agent accounts can be completed without a provider'; END IF;
    IF w.status NOT IN ('pending','investigating','approved','failed') THEN RAISE EXCEPTION 'Cannot complete in status %', w.status; END IF;
    ref := coalesce(w.payout_reference, 'SWW-' || replace(gen_random_uuid()::text,'-',''));
    UPDATE public.withdrawals SET status = 'successful', payout_reference = ref, last_error = NULL,
      note = 'DEMO — Agent withdrawal completed; no provider payout', reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    WHERE id = w.id;
    UPDATE public.transactions SET status = 'successful', processed_by = auth.uid(),
      note = 'DEMO — Agent withdrawal completed; no real money sent', updated_at = now()
    WHERE id = w.transaction_id;
  ELSIF _action = 'reject' THEN
    IF _note IS NULL OR length(trim(_note)) < 3 THEN RAISE EXCEPTION 'Rejection reason required'; END IF;
    IF w.status NOT IN ('pending','investigating','failed','approved') THEN RAISE EXCEPTION 'Cannot reject in status %', w.status; END IF;
    PERFORM public._withdrawal_refund(w.id, 'rejected', _note);
  ELSE
    RAISE EXCEPTION 'Unknown action';
  END IF;
  PERFORM public.log_audit('withdrawal_' || _action, 'withdrawals', w.id::text,
    jsonb_build_object('amount', w.amount, 'user', w.user_id, 'note', _note, 'from', w.status, 'demo', demo_agent));
  SELECT * INTO w FROM public.withdrawals WHERE id = _withdrawal_id;
  RETURN jsonb_build_object('status', w.status, 'payout_reference', w.payout_reference, 'demo', demo_agent);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_withdrawal_action(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_withdrawal_action(uuid,text,text) TO authenticated;