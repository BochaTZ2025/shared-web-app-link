CREATE OR REPLACE FUNCTION public.admin_withdrawal_action(_withdrawal_id uuid, _action text, _note text DEFAULT NULL::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w public.withdrawals; ref text;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Not authorized'; end if;
  select * into w from public.withdrawals where id = _withdrawal_id for update;
  if w.id is null then raise exception 'Withdrawal not found'; end if;
  if _action = 'investigate' then
    if w.status not in ('pending','failed') then raise exception 'Cannot investigate in status %', w.status; end if;
    update public.withdrawals set status = 'investigating', note = _note, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now() where id = w.id;
  elsif _action = 'approve' then
    if w.status not in ('pending','investigating','failed') then raise exception 'Cannot approve in status %', w.status; end if;
    ref := 'SWW-' || replace(gen_random_uuid()::text,'-','');
    update public.withdrawals set status = 'approved', payout_reference = ref, last_error = null, note = coalesce(_note, note), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now() where id = w.id;
  elsif _action = 'complete_agent' then
    -- Agent demo accounts only: balance was already deducted at request; mark paid without a provider payout.
    if not exists (select 1 from public.agents a where a.user_id = w.user_id) then raise exception 'Only agent accounts can be completed manually'; end if;
    if w.status not in ('pending','investigating','approved','failed') then raise exception 'Cannot complete in status %', w.status; end if;
    ref := coalesce(w.payout_reference, 'SWW-' || replace(gen_random_uuid()::text,'-',''));
    update public.withdrawals set status = 'successful', payout_reference = ref, last_error = null, note = coalesce(_note, 'Agent manual payout'), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now() where id = w.id;
    update public.transactions set status = 'successful', processed_by = auth.uid(), updated_at = now() where id = w.transaction_id;
  elsif _action = 'reject' then
    if _note is null or length(trim(_note)) < 3 then raise exception 'Rejection reason required'; end if;
    if w.status not in ('pending','investigating','failed','approved') then raise exception 'Cannot reject in status %', w.status; end if;
    perform public._withdrawal_refund(w.id, 'rejected', _note);
  else raise exception 'Unknown action'; end if;
  perform public.log_audit('withdrawal_' || _action, 'withdrawals', w.id::text, jsonb_build_object('amount', w.amount, 'user', w.user_id, 'note', _note, 'from', w.status));
  select * into w from public.withdrawals where id = _withdrawal_id;
  return jsonb_build_object('status', w.status, 'payout_reference', w.payout_reference);
end $function$;