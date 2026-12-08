create or replace function public._withdrawal_refund(_id uuid, _status text, _note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare w public.withdrawals; nb numeric;
begin
  select * into w from public.withdrawals where id = _id for update;
  if w.status in ('rejected','successful') then return; end if;
  update public.withdrawals set status = _status, note = _note, updated_at = now(), reviewed_at = coalesce(reviewed_at, now()) where id = w.id;
  update public.wallets set balance = balance + w.amount, updated_at = now() where user_id = w.user_id returning balance into nb;
  update public.transactions set status = 'reversed', balance_after = nb, updated_at = now(), note = coalesce(_note, 'Funds returned') where id = w.transaction_id;
end $$;
revoke all on function public._withdrawal_refund(uuid,text,text) from public, anon, authenticated;
grant execute on function public._withdrawal_refund(uuid,text,text) to service_role;

create or replace function public.admin_withdrawal_action(_withdrawal_id uuid, _action text, _note text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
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
  elsif _action = 'reject' then
    if _note is null or length(trim(_note)) < 3 then raise exception 'Rejection reason required'; end if;
    if w.status not in ('pending','investigating','failed','approved') then raise exception 'Cannot reject in status %', w.status; end if;
    perform public._withdrawal_refund(w.id, 'rejected', _note);
  else raise exception 'Unknown action'; end if;
  perform public.log_audit('withdrawal_' || _action, 'withdrawals', w.id::text, jsonb_build_object('amount', w.amount, 'user', w.user_id, 'note', _note, 'from', w.status));
  select * into w from public.withdrawals where id = _withdrawal_id;
  return jsonb_build_object('status', w.status, 'payout_reference', w.payout_reference);
end $$;
revoke all on function public.admin_withdrawal_action(uuid,text,text) from public, anon;
grant execute on function public.admin_withdrawal_action(uuid,text,text) to authenticated;

create or replace function public.admin_review_withdrawal(_withdrawal_id uuid, _approve boolean, _note text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.admin_withdrawal_action(_withdrawal_id, case when _approve then 'approve' else 'reject' end, _note);
end $$;
revoke all on function public.admin_review_withdrawal(uuid,boolean,text) from public, anon;
grant execute on function public.admin_review_withdrawal(uuid,boolean,text) to authenticated;

create or replace function public.withdrawal_gateway_update(_ref text, _state text, _provider_ref text, _error text, _payload jsonb)
returns text language plpgsql security definer set search_path to 'public' as $$
declare w public.withdrawals;
begin
  select * into w from public.withdrawals where payout_reference = _ref for update;
  if w.id is null then return 'not_found'; end if;
  if w.status = 'successful' then return 'already_successful'; end if;
  if _state = 'processing' then
    if w.status <> 'approved' then return 'skip'; end if;
    update public.withdrawals set status = 'processing', provider_ref = nullif(_provider_ref,''), updated_at = now() where id = w.id;
  elsif _state = 'successful' then
    if w.status not in ('processing','approved') then return 'skip_' || w.status; end if;
    insert into public.payment_records(transaction_id, provider, provider_ref, payload, verified)
    values (w.transaction_id, 'ABLINER', _ref || '-paid', _payload, true) on conflict (provider_ref) do nothing;
    update public.withdrawals set status = 'successful', provider_ref = coalesce(nullif(_provider_ref,''), provider_ref), updated_at = now() where id = w.id;
    update public.transactions set status = 'successful', updated_at = now() where id = w.transaction_id;
  elsif _state = 'failed' then
    if w.status not in ('processing','approved') then return 'skip_' || w.status; end if;
    update public.withdrawals set status = 'failed', last_error = left(_error, 300), updated_at = now() where id = w.id;
  end if;
  return 'ok';
end $$;
revoke all on function public.withdrawal_gateway_update(text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.withdrawal_gateway_update(text,text,text,text,jsonb) to service_role;

create or replace function public.request_withdrawal(_amount numeric, _phone text, _provider text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); bal numeric; tid uuid; wid uuid; minw numeric;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if exists (select 1 from public.profiles where id = uid and status <> 'active') then raise exception 'Account suspended'; end if;
  select coalesce((payment_settings->>'min_withdrawal')::numeric, 2000) into minw from public.site_settings where id = 1;
  if _amount is null or _amount < minw then raise exception 'Minimum withdrawal is %', minw; end if;
  if _amount > 3000000 then raise exception 'Maximum withdrawal is 3,000,000'; end if;
  if _phone !~ '^\+?255[0-9]{9}$' and _phone !~ '^0[67][0-9]{8}$' then raise exception 'Enter a valid Tanzanian phone number'; end if;
  if _provider not in ('M-Pesa','Tigo Pesa','Airtel Money','HaloPesa') then raise exception 'Unsupported provider'; end if;
  if exists (select 1 from public.withdrawals where user_id = uid and status in ('pending','investigating','approved','processing')) then
    raise exception 'Una ombi la kutoa pesa linalosubiri / You already have a pending withdrawal'; end if;
  select balance into bal from public.wallets where user_id = uid for update;
  if bal < _amount then raise exception 'Insufficient balance'; end if;
  update public.wallets set balance = balance - _amount, updated_at = now() where user_id = uid;
  insert into public.transactions(user_id, type, amount, status, reference, provider, phone, balance_after, note)
  values (uid, 'withdrawal', -_amount, 'pending', 'WD-' || gen_random_uuid()::text, _provider, _phone, bal - _amount, 'Withdrawal request') returning id into tid;
  insert into public.withdrawals(user_id, transaction_id, amount, phone, provider) values (uid, tid, _amount, _phone, _provider) returning id into wid;
  return wid;
end $$;
revoke all on function public.request_withdrawal(numeric,text,text) from public, anon;
grant execute on function public.request_withdrawal(numeric,text,text) to authenticated;

create or replace function public.admin_wallet_adjust(_user_id uuid, _kind text, _amount numeric, _reason text, _reference text, _note text default null, _confirm_large boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare w public.wallets; prev numeric; nb numeric;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Not authorized'; end if;
  if _kind not in ('cash','bonus','locked_bonus') then raise exception 'Invalid balance type'; end if;
  if _amount is null or _amount = 0 then raise exception 'Amount required'; end if;
  if _reason not in ('correction','promotion','refund','goodwill','chargeback','other') then raise exception 'Invalid reason'; end if;
  if _reference is null or length(trim(_reference)) < 4 then raise exception 'Reference required'; end if;
  if exists (select 1 from public.wallet_adjustments where reference = trim(_reference)) then raise exception 'Duplicate reference - adjustment already applied'; end if;
  if abs(_amount) >= 500000 and not coalesce(_confirm_large,false) then raise exception 'LARGE_CONFIRM: large adjustment needs extra confirmation'; end if;
  select * into w from public.wallets where user_id = _user_id for update;
  if w.user_id is null then raise exception 'Wallet not found'; end if;
  prev := case _kind when 'cash' then w.balance when 'bonus' then w.bonus_balance else w.locked_bonus end;
  nb := prev + _amount;
  if nb < 0 then raise exception 'Balance cannot go negative'; end if;
  if _kind = 'cash' then update public.wallets set balance = nb, updated_at = now() where user_id = _user_id;
  elsif _kind = 'bonus' then update public.wallets set bonus_balance = nb, updated_at = now() where user_id = _user_id;
  else update public.wallets set locked_bonus = nb, updated_at = now() where user_id = _user_id; end if;
  insert into public.wallet_adjustments(user_id, admin_id, kind, amount, reason, note, reference, prev_balance, new_balance)
  values (_user_id, auth.uid(), _kind, _amount, _reason, _note, trim(_reference), prev, nb);
  insert into public.transactions(user_id, type, amount, status, reference, provider, balance_after, note, processed_by)
  values (_user_id, case when _kind = 'cash' then 'adjustment'::public.tx_type else 'bonus'::public.tx_type end, _amount, 'successful',
    'ADJ-' || trim(_reference), case when _kind = 'cash' then 'ADMIN' else 'ADMIN-BONUS' end, nb, _reason || coalesce(': ' || _note, ''), auth.uid());
  perform public.log_audit('wallet_adjustment', 'wallets', _user_id::text, jsonb_build_object('kind',_kind,'amount',_amount,'reason',_reason,'reference',_reference,'prev',prev,'new',nb));
  return jsonb_build_object('prev', prev, 'new', nb);
end $$;
revoke all on function public.admin_wallet_adjust(uuid,text,numeric,text,text,text,boolean) from public, anon;
grant execute on function public.admin_wallet_adjust(uuid,text,numeric,text,text,text,boolean) to authenticated;

create or replace function public.abliner_settle_deposit(_ref text, _paid boolean, _provider_ref text, _payload jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare t public.transactions; newbal numeric;
begin
  select * into t from public.transactions where reference = _ref and provider = 'ABLINER' and type = 'deposit' for update;
  if t.id is null then return 'not_found'; end if;
  if t.status <> 'pending' then return 'already_' || t.status; end if;
  insert into public.payment_records(transaction_id, provider, provider_ref, payload, verified)
  values (t.id, 'ABLINER', coalesce(nullif(_provider_ref,''), _ref) || '-' || case when _paid then 'paid' else 'failed' end, _payload, true)
  on conflict (provider_ref) do nothing;
  if _paid then
    update public.wallets set balance = balance + t.amount, updated_at = now() where user_id = t.user_id returning balance into newbal;
    update public.transactions set status = 'successful', balance_after = newbal, updated_at = now() where id = t.id;
    return 'credited';
  else
    update public.transactions set status = 'failed', updated_at = now() where id = t.id;
    return 'failed';
  end if;
end $$;
revoke execute on function public.abliner_settle_deposit(text, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.abliner_settle_deposit(text, boolean, text, jsonb) to service_role;

create or replace function public.sonicpesa_settle_deposit(_order_id text, _amount numeric, _currency text, _provider_ref text, _payload jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare t public.transactions; nb numeric; receipt_id uuid;
begin
 select * into t from public.transactions where gateway_order_id = _order_id and provider = 'SONICPESA' and type = 'deposit' for update;
 if t.id is null then return 'not_found'; end if;
 if _amount is distinct from t.amount or _currency <> 'TZS' or _currency is null then raise exception 'Payment amount or currency mismatch'; end if;
 if t.status <> 'pending' then return 'already_' || t.status; end if;
 if nullif(_provider_ref,'') is null then raise exception 'Missing payment reference'; end if;
 insert into public.payment_records(transaction_id,provider,provider_ref,payload,verified) values(t.id,'SONICPESA','sonic-payment-' || _provider_ref,_payload,true) on conflict(provider_ref) do nothing returning id into receipt_id;
 if receipt_id is null then raise exception 'Payment reference already consumed'; end if;
 update public.wallets set balance=balance+t.amount,updated_at=now() where user_id=t.user_id returning balance into nb;
 if nb is null then raise exception 'Wallet missing'; end if;
 update public.transactions set status='successful',balance_after=nb,updated_at=now() where id=t.id;
 return 'credited';
end $$;
revoke all on function public.sonicpesa_settle_deposit(text,numeric,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.sonicpesa_settle_deposit(text,numeric,text,text,jsonb) to service_role;

create or replace function public.sonicpesa_begin_payout(_id uuid) returns boolean language plpgsql security definer set search_path=public as $$
begin
 update public.withdrawals set status='processing',gateway_provider='SONICPESA',last_error=null,updated_at=now() where id=_id and status='approved' and payout_reference is not null and provider_ref is null;
 return found;
end $$;
revoke all on function public.sonicpesa_begin_payout(uuid) from public,anon,authenticated;
grant execute on function public.sonicpesa_begin_payout(uuid) to service_role;

create or replace function public.sonicpesa_settle_payout(_withdrawal_id text,_amount numeric,_payload jsonb) returns text language plpgsql security definer set search_path=public as $$
declare w public.withdrawals;
begin
 select * into w from public.withdrawals where gateway_provider='SONICPESA' and provider_ref=_withdrawal_id for update;
 if w.id is null then return 'not_found'; end if;
 if _amount is distinct from w.amount then raise exception 'Payout amount mismatch'; end if;
 if w.status='successful' then return 'already_successful'; end if;
 if w.status<>'processing' then return 'skip_' || w.status; end if;
 insert into public.payment_records(transaction_id,provider,provider_ref,payload,verified) values(w.transaction_id,'SONICPESA','sonic-payout-' || _withdrawal_id,_payload,true);
 update public.withdrawals set status='successful',last_error=null,updated_at=now() where id=w.id;
 update public.transactions set status='successful',updated_at=now() where id=w.transaction_id;
 return 'successful';
end $$;
revoke all on function public.sonicpesa_settle_payout(text,numeric,jsonb) from public,anon,authenticated;
grant execute on function public.sonicpesa_settle_payout(text,numeric,jsonb) to service_role;

create or replace function public.claim_bonus(_campaign_id uuid, _promo_code text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.bonus_campaigns; dep public.transactions; amt numeric; qual numeric := 0; qtx uuid; cid uuid; nb numeric; used int;
begin
  if uid is null then raise exception 'Ingia kwanza / Please log in'; end if;
  if exists (select 1 from public.profiles where id = uid and status <> 'active') then raise exception 'Account suspended'; end if;
  if _campaign_id is null and _promo_code is not null then
    select * into c from public.bonus_campaigns where kind = 'promo_code' and upper(promo_code) = upper(trim(_promo_code));
  else
    select * into c from public.bonus_campaigns where id = _campaign_id;
  end if;
  if c.id is null or not c.active then raise exception 'Offer not available'; end if;
  if c.kind = 'promo_code' and (c.promo_code is null or upper(coalesce(_promo_code,'')) <> upper(c.promo_code)) then raise exception 'Invalid promo code'; end if;
  if c.starts_at is not null and now() < c.starts_at then raise exception 'Offer has not started'; end if;
  if c.ends_at is not null and now() > c.ends_at then raise exception 'Offer has ended'; end if;
  perform 1 from public.bonus_campaigns where id = c.id for update;
  if exists (select 1 from public.bonus_claims where campaign_id = c.id and user_id = uid) then raise exception 'You already claimed this offer'; end if;
  if c.claim_limit is not null then
    select count(*) into used from public.bonus_claims where campaign_id = c.id;
    if used >= c.claim_limit then raise exception 'Offer limit reached'; end if;
  end if;
  if c.kind = 'welcome' or c.eligible_group = 'new_users' then
    if exists (select 1 from public.bonus_claims bc join public.bonus_campaigns k on k.id = bc.campaign_id where bc.user_id = uid and k.kind = 'welcome') then raise exception 'Welcome bonus already received'; end if;
    if exists (select 1 from public.bets where user_id = uid) then raise exception 'Offer is only for new players'; end if;
  end if;
  if c.kind = 'deposit' or c.eligible_group = 'depositors' or c.min_deposit > 0 then
    select * into dep from public.transactions t
      where t.user_id = uid and t.type = 'deposit' and t.status = 'successful' and t.provider in ('ABLINER', 'SONICPESA')
        and t.amount >= c.min_deposit
        and (c.starts_at is null or t.created_at >= c.starts_at)
        and not exists (select 1 from public.bonus_claims b where b.qualifying_tx_id = t.id)
      order by t.created_at desc limit 1;
    if dep.id is null then raise exception 'A qualifying deposit of at least TSH % is required', c.min_deposit; end if;
    qual := dep.amount; qtx := dep.id;
  end if;
  if c.kind = 'deposit' then amt := round(qual * c.deposit_pct / 100, 2); else amt := c.fixed_amount; end if;
  if c.max_bonus > 0 then amt := least(amt, c.max_bonus); end if;
  if amt is null or amt <= 0 then raise exception 'Offer is not configured'; end if;
  insert into public.bonus_claims(campaign_id, user_id, qualifying_tx_id, qualifying_amount, amount, wagering_required, expires_at)
  values (c.id, uid, qtx, qual, amt, round(amt * c.wagering_multiplier, 2), now() + make_interval(days => c.expiry_days))
  returning id into cid;
  update public.wallets set bonus_balance = bonus_balance + amt, updated_at = now() where user_id = uid returning bonus_balance into nb;
  if nb is null then raise exception 'Wallet not found'; end if;
  insert into public.transactions(user_id, type, amount, status, reference, provider, balance_after, note)
  values (uid, 'bonus', amt, 'successful', 'BONUS-' || cid::text, 'BONUS', nb, c.title);
  perform public.log_audit('bonus_claimed', 'bonus_claims', cid::text, jsonb_build_object('campaign', c.id, 'amount', amt, 'qualifying', qual));
  return jsonb_build_object('claim_id', cid, 'amount', amt, 'wagering_required', round(amt * c.wagering_multiplier, 2));
end $$;

create or replace function public.my_bonus_progress()
returns table(claim_id uuid, title text, amount numeric, wagering_required numeric, wagered numeric, status text, expires_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select bc.id, k.title, bc.amount, bc.wagering_required,
    least(bc.wagering_required, coalesce((select sum(b.stake) from public.bets b where b.user_id = bc.user_id and b.placed_at >= bc.created_at and b.placed_at <= bc.expires_at), 0)),
    case when bc.status = 'active' and now() > bc.expires_at then 'expired' else bc.status end,
    bc.expires_at, bc.created_at
  from public.bonus_claims bc join public.bonus_campaigns k on k.id = bc.campaign_id
  where bc.user_id = auth.uid() order by bc.created_at desc
$$;

create or replace function public.release_bonus(_claim_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare bc public.bonus_claims; wag numeric; w public.wallets; nb numeric;
begin
  select * into bc from public.bonus_claims where id = _claim_id and user_id = auth.uid() for update;
  if bc.id is null then raise exception 'Bonus not found'; end if;
  if bc.status <> 'active' then raise exception 'Bonus is %', bc.status; end if;
  select * into w from public.wallets where user_id = bc.user_id for update;
  if now() > bc.expires_at then
    update public.bonus_claims set status = 'expired' where id = bc.id;
    update public.wallets set bonus_balance = greatest(bonus_balance - bc.amount, 0), updated_at = now() where user_id = bc.user_id;
    perform public.log_audit('bonus_expired', 'bonus_claims', bc.id::text, jsonb_build_object('amount', bc.amount));
    return jsonb_build_object('status','expired');
  end if;
  select coalesce(sum(stake),0) into wag from public.bets where user_id = bc.user_id and placed_at >= bc.created_at and placed_at <= bc.expires_at;
  if wag < bc.wagering_required then raise exception 'Wagering not complete: TSH % of %', wag, bc.wagering_required; end if;
  if w.bonus_balance < bc.amount then raise exception 'Bonus balance mismatch - contact support'; end if;
  update public.wallets set bonus_balance = bonus_balance - bc.amount, balance = balance + bc.amount, updated_at = now() where user_id = bc.user_id returning balance into nb;
  update public.bonus_claims set status = 'completed', completed_at = now() where id = bc.id;
  insert into public.transactions(user_id, type, amount, status, reference, provider, balance_after, note)
  values (bc.user_id, 'bonus', bc.amount, 'successful', 'BONUS-REL-' || bc.id::text, 'BONUS', nb, 'Bonus released to cash');
  perform public.log_audit('bonus_released', 'bonus_claims', bc.id::text, jsonb_build_object('amount', bc.amount));
  return jsonb_build_object('status','completed','amount', bc.amount);
end $$;

create or replace function public.admin_cancel_bonus(_claim_id uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare bc public.bonus_claims;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Not authorized'; end if;
  if _reason is null or length(trim(_reason)) < 3 then raise exception 'Reason required'; end if;
  select * into bc from public.bonus_claims where id = _claim_id for update;
  if bc.id is null then raise exception 'Bonus not found'; end if;
  if bc.status <> 'active' then raise exception 'Only active bonuses can be cancelled'; end if;
  update public.bonus_claims set status = 'cancelled' where id = bc.id;
  update public.wallets set bonus_balance = greatest(bonus_balance - bc.amount, 0), updated_at = now() where user_id = bc.user_id;
  perform public.log_audit('bonus_cancelled', 'bonus_claims', bc.id::text, jsonb_build_object('amount', bc.amount, 'reason', _reason));
end $$;
revoke execute on function public.claim_bonus(uuid,text), public.my_bonus_progress(), public.release_bonus(uuid), public.admin_cancel_bonus(uuid,text) from public, anon;
grant execute on function public.claim_bonus(uuid,text), public.my_bonus_progress(), public.release_bonus(uuid), public.admin_cancel_bonus(uuid,text) to authenticated;

create or replace function public._aviator_mult(_started timestamptz) returns numeric language sql stable as $$
  select greatest(1.00, floor(exp(0.07 * greatest(0, extract(epoch from clock_timestamp() - _started) - 1)) * 100) / 100)
$$;

create or replace function public.aviator_start(_stake numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s public.site_settings; bal numeric; r float8; cp numeric; rid uuid; st timestamptz;
begin
  if uid is null then raise exception 'Ingia kwanza ili kucheza'; end if;
  if exists (select 1 from public.profiles where id = uid and status <> 'active') then raise exception 'Akaunti yako imesimamishwa'; end if;
  select * into s from public.site_settings where id = 1;
  if s.maintenance_mode then raise exception 'Mfumo uko kwenye matengenezo'; end if;
  if _stake is null or _stake < s.min_stake then raise exception 'Dau la chini ni % %', s.min_stake, s.currency; end if;
  if _stake > s.max_stake then raise exception 'Dau la juu ni % %', s.max_stake, s.currency; end if;
  if exists (select 1 from public.aviator_rounds where user_id = uid and status = 'flying'
             and public._aviator_mult(started_at) < crash_point) then raise exception 'Una mchezo unaoendelea'; end if;
  update public.aviator_rounds set status = 'crashed', ended_at = now() where user_id = uid and status = 'flying';
  select balance into bal from public.wallets where user_id = uid for update;
  if bal is null or bal < _stake then raise exception 'Salio halitoshi'; end if;
  r := random();
  cp := case when r < 0.03 then 1.00 else greatest(1.00, floor(97.0 / (1 - r)) / 100) end;
  cp := least(cp, 1000);
  update public.wallets set balance = balance - _stake, updated_at = now() where user_id = uid;
  insert into public.aviator_rounds(user_id, stake, crash_point) values (uid, _stake, cp) returning id, started_at into rid, st;
  insert into public.transactions(user_id, type, amount, status, reference, provider, balance_after, note)
  values (uid, 'bet_stake', -_stake, 'successful', 'AVI-' || rid::text, 'AVIATOR', bal - _stake, 'Aviator stake');
  return jsonb_build_object('id', rid, 'server_now', clock_timestamp(), 'started_at', st, 'balance', bal - _stake);
end $$;

create or replace function public.aviator_status(_round_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.aviator_rounds; m numeric;
begin
  select * into r from public.aviator_rounds where id = _round_id and user_id = auth.uid() for update;
  if r.id is null then raise exception 'Round not found'; end if;
  if r.status = 'flying' then
    m := public._aviator_mult(r.started_at);
    if m >= r.crash_point then
      update public.aviator_rounds set status = 'crashed', ended_at = now() where id = r.id;
      return jsonb_build_object('status','crashed','crash_point', r.crash_point);
    end if;
    return jsonb_build_object('status','flying','multiplier', m);
  end if;
  return jsonb_build_object('status', r.status, 'crash_point', r.crash_point, 'cashout_multiplier', r.cashout_multiplier, 'payout', r.payout);
end $$;

create or replace function public.aviator_cashout(_round_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.aviator_rounds; m numeric; pay numeric; s public.site_settings; newbal numeric;
begin
  select * into r from public.aviator_rounds where id = _round_id and user_id = auth.uid() for update;
  if r.id is null then raise exception 'Round not found'; end if;
  if r.status <> 'flying' then return jsonb_build_object('status', r.status, 'crash_point', r.crash_point, 'payout', r.payout); end if;
  m := public._aviator_mult(r.started_at);
  if m >= r.crash_point then
    update public.aviator_rounds set status = 'crashed', ended_at = now() where id = r.id;
    return jsonb_build_object('status','crashed','crash_point', r.crash_point);
  end if;
  select * into s from public.site_settings where id = 1;
  pay := least(round(r.stake * m, 2), s.max_payout);
  update public.aviator_rounds set status = 'cashed', cashout_multiplier = m, payout = pay, ended_at = now() where id = r.id;
  update public.wallets set balance = balance + pay, updated_at = now() where user_id = r.user_id returning balance into newbal;
  insert into public.transactions(user_id, type, amount, status, reference, provider, balance_after, note)
  values (r.user_id, 'bet_win', pay, 'successful', 'AVIW-' || r.id::text, 'AVIATOR', newbal, 'Aviator cash out x' || m);
  return jsonb_build_object('status','cashed','multiplier', m, 'payout', pay, 'balance', newbal, 'crash_point', r.crash_point);
end $$;

create or replace function public.aviator_history() returns table(id uuid, stake numeric, crash_point numeric, cashout_multiplier numeric, payout numeric, status text, started_at timestamptz)
language sql stable security definer set search_path = public as $$
  select id, stake, case when status = 'flying' then null else crash_point end, cashout_multiplier, payout, status, started_at
  from public.aviator_rounds where user_id = auth.uid() order by started_at desc limit 20
$$;
revoke execute on function public.aviator_start(numeric), public.aviator_status(uuid), public.aviator_cashout(uuid), public.aviator_history(), public._aviator_mult(timestamptz) from public, anon;
grant execute on function public.aviator_start(numeric), public.aviator_status(uuid), public.aviator_cashout(uuid), public.aviator_history() to authenticated;

create or replace function public._fit_lambdas(p1 float8, px float8, p2 float8, out bh float8, out ba float8)
language plpgsql immutable as $$
declare
  best float8 := 1e9; err float8; lh float8; la float8; q1 float8; qx float8; q2 float8;
  ph float8[]; pa float8[]; i int; j int; c int; f float8; step float8; lo_h float8; lo_a float8; n int;
begin
  for pass in 1..2 loop
    if pass = 1 then step := 0.2; lo_h := 0.2; lo_a := 0.2; n := 22;
    else step := 0.05; lo_h := greatest(bh - 0.2, 0.05); lo_a := greatest(ba - 0.2, 0.05); n := 8; end if;
    for a1 in 0..n loop
      lh := lo_h + a1*step;
      ph := array[exp(-lh)]::float8[]; f := exp(-lh);
      for c in 1..7 loop f := f*lh/c; ph := ph || f; end loop;
      for a2 in 0..n loop
        la := lo_a + a2*step;
        pa := array[exp(-la)]::float8[]; f := exp(-la);
        for c in 1..7 loop f := f*la/c; pa := pa || f; end loop;
        q1:=0; qx:=0; q2:=0;
        for i in 1..8 loop for j in 1..8 loop
          if i>j then q1:=q1+ph[i]*pa[j]; elsif i=j then qx:=qx+ph[i]*pa[j]; else q2:=q2+ph[i]*pa[j]; end if;
        end loop; end loop;
        err := (q1-p1)^2 + (qx-px)^2 + (q2-p2)^2;
        if err < best then best := err; bh := lh; ba := la; end if;
      end loop;
    end loop;
  end loop;
end $$;

create or replace function public.auto_markets(_match_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o1 numeric; ox numeric; o2 numeric; s numeric; p1 float8; px float8; p2 float8;
  bh float8; ba float8; ph float8[]; pa float8[]; f float8; i int; j int; c int;
  mk uuid; rec record; marg constant float8 := 1.07;
  over15 float8:=0; over25 float8:=0; over35 float8:=0; btts float8:=0; other float8 := 1;
begin
  select max(o.price) filter (where o.label='1'), max(o.price) filter (where o.label='X'), max(o.price) filter (where o.label='2')
    into o1, ox, o2 from public.odds o join public.markets k on k.id=o.market_id where k.match_id=_match_id and k.name='1X2';
  if o1 is null or ox is null or o2 is null then return; end if;
  s := 1/o1 + 1/ox + 1/o2; p1 := (1/o1)/s; px := (1/ox)/s; p2 := (1/o2)/s;
  select * into bh, ba from public._fit_lambdas(p1, px, p2);
  ph := array[exp(-bh)]::float8[]; f := exp(-bh); for c in 1..9 loop f := f*bh/c; ph := ph || f; end loop;
  pa := array[exp(-ba)]::float8[]; f := exp(-ba); for c in 1..9 loop f := f*ba/c; pa := pa || f; end loop;
  for i in 0..9 loop for j in 0..9 loop
    if i+j>1 then over15:=over15+ph[i+1]*pa[j+1]; end if;
    if i+j>2 then over25:=over25+ph[i+1]*pa[j+1]; end if;
    if i+j>3 then over35:=over35+ph[i+1]*pa[j+1]; end if;
    if i>0 and j>0 then btts:=btts+ph[i+1]*pa[j+1]; end if;
  end loop; end loop;
  create temp table if not exists _am(mname text, msort int, label text, lsort int, p float8) on commit drop;
  delete from _am;
  insert into _am values
    ('Double Chance',1,'1X',0,p1+px),('Double Chance',1,'X2',1,px+p2),('Double Chance',1,'12',2,p1+p2),
    ('Over/Under 1.5',2,'Over 1.5',0,over15),('Over/Under 1.5',2,'Under 1.5',1,1-over15),
    ('Over/Under 2.5',3,'Over 2.5',0,over25),('Over/Under 2.5',3,'Under 2.5',1,1-over25),
    ('Over/Under 3.5',4,'Over 3.5',0,over35),('Over/Under 3.5',4,'Under 3.5',1,1-over35),
    ('Both Teams To Score',5,'Yes',0,btts),('Both Teams To Score',5,'No',1,1-btts);
  for i in 0..4 loop for j in 0..4 loop
    insert into _am values ('Correct Score',6,i||'-'||j,i*5+j,ph[i+1]*pa[j+1]);
    other := other - ph[i+1]*pa[j+1];
  end loop; end loop;
  insert into _am values ('Correct Score',6,'Other',99,greatest(other,0.001));
  for rec in select distinct mname, msort from _am loop
    mk := null;
    select id into mk from public.markets where match_id=_match_id and name=rec.mname;
    if mk is null then insert into public.markets(match_id,name,sort) values (_match_id,rec.mname,rec.msort) returning id into mk;
    elsif (select status from public.markets where id=mk) = 'settled' then continue; end if;
    update public.odds o set price = least(greatest(round((1/(greatest(a.p,0.0005)*marg))::numeric,2),1.01),500), updated_at=now()
      from _am a where a.mname=rec.mname and o.market_id=mk and o.label=a.label;
    insert into public.odds(market_id,label,price,sort)
      select mk, a.label, least(greatest(round((1/(greatest(a.p,0.0005)*marg))::numeric,2),1.01),500), a.lsort
      from _am a where a.mname=rec.mname and not exists (select 1 from public.odds o where o.market_id=mk and o.label=a.label);
  end loop;
end $$;
revoke execute on function public.auto_markets(uuid) from public, anon;
grant execute on function public.auto_markets(uuid) to authenticated, service_role;

create or replace function public.trg_auto_markets() returns trigger language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  if pg_trigger_depth() > 1 then return null; end if;
  select k.match_id into mid from public.markets k where k.id = new.market_id and k.name = '1X2';
  if mid is not null and (select count(*) from public.odds where market_id = new.market_id) >= 3 then
    perform public.auto_markets(mid);
  end if;
  return null;
end $$;
create trigger odds_auto_markets after insert or update of price on public.odds
  for each row execute function public.trg_auto_markets();