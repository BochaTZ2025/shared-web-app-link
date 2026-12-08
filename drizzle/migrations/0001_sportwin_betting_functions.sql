create or replace function public.calc_payout(_stake numeric, _prices numeric[], _cfg jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  odds numeric := 1; p numeric; qual int := 0; pct numeric := 0; r jsonb;
  gross numeric; net numeric; bonus numeric; taxable numeric; tax numeric; payout numeric;
  rate numeric := coalesce((_cfg->>'tax_rate')::numeric, 0);
  minodds numeric := coalesce((_cfg->>'bonus_min_odds')::numeric, 1);
  maxp numeric := coalesce((_cfg->>'max_payout')::numeric, 1e15);
begin
  foreach p in array coalesce(_prices, '{}') loop
    odds := odds * p;
    if p >= minodds then qual := qual + 1; end if;
  end loop;
  if qual > 0 then
    for r in select * from jsonb_array_elements(coalesce(_cfg->'bonus_rules','[]'::jsonb)) loop
      if (r->>'legs')::int <= qual and (r->>'pct')::numeric > pct then pct := (r->>'pct')::numeric; end if;
    end loop;
  end if;
  gross := round(_stake * odds, 2);
  net := greatest(gross - _stake, 0);
  bonus := round(net * pct / 100, 2);
  taxable := net + case when coalesce((_cfg->>'tax_include_bonus')::boolean, true) then bonus else 0 end;
  tax := round(taxable * rate / 100, 2);
  payout := least(gross + bonus - tax, maxp);
  return jsonb_build_object('total_odds', round(odds, 2), 'gross', gross, 'net', net, 'bonus_pct', pct, 'bonus', bonus,
    'taxable', taxable, 'tax_rate', rate, 'tax', tax, 'payout', round(payout, 2), 'qualifying_legs', qual);
end $$;

create or replace function public.payout_config() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('tax_rate', tax_rate, 'tax_include_bonus', tax_include_bonus, 'bonus_min_odds', bonus_min_odds,
    'bonus_rules', bonus_rules, 'max_payout', max_payout) from public.site_settings where id = 1
$$;

create or replace function public.place_bet_v2(_odd_ids uuid[], _stake numeric, _expected_prices numeric[], _accept_changes boolean, _request_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); s public.site_settings; lim public.rg_limits;
  n int; found int; distinct_matches int; bad int; changed int; prices numeric[];
  bal numeric; bid uuid; daily numeric; cfg jsonb; calc jsonb; code text; existing uuid;
begin
  if uid is null then raise exception 'Please log in to place a bet'; end if;
  if _request_id is not null then
    select id into existing from public.bets where request_id = _request_id and user_id = uid;
    if existing is not null then return existing; end if;
  end if;
  select * into s from public.site_settings where id = 1;
  if s.maintenance_mode then raise exception 'Site is under maintenance. Please try later.'; end if;
  if exists (select 1 from public.profiles where id = uid and status <> 'active') then raise exception 'Your account is suspended'; end if;
  n := coalesce(array_length(_odd_ids, 1), 0);
  if n = 0 or n > 20 then raise exception 'Select between 1 and 20 selections'; end if;
  if (select count(distinct x) from unnest(_odd_ids) x) <> n then raise exception 'Duplicate selections'; end if;
  if _stake is null or _stake < s.min_stake then raise exception 'Minimum stake is TSH %', s.min_stake; end if;
  if _stake > s.max_stake then raise exception 'Maximum stake is TSH %', s.max_stake; end if;
  select * into lim from public.rg_limits where user_id = uid;
  if lim.self_excluded_until is not null and lim.self_excluded_until > now() then raise exception 'You are self-excluded until %', lim.self_excluded_until; end if;
  if lim.daily_stake_limit is not null then
    select coalesce(sum(stake),0) into daily from public.bets where user_id = uid and placed_at > now() - interval '1 day';
    if daily + _stake > lim.daily_stake_limit then raise exception 'Daily stake limit reached'; end if;
  end if;
  select count(*), count(distinct m.id),
         count(*) filter (where k.status <> 'open' or not m.published or m.status not in ('upcoming','live') or (m.status = 'upcoming' and m.kickoff_at <= now()) or o.result <> 'pending'),
         count(*) filter (where _expected_prices is not null and o.price <> coalesce(_expected_prices[array_position(_odd_ids, o.id)], o.price)),
         array_agg(o.price)
    into found, distinct_matches, bad, changed, prices
  from public.odds o join public.markets k on k.id = o.market_id join public.matches m on m.id = k.match_id
  where o.id = any(_odd_ids);
  if found <> n then raise exception 'Some selections are no longer available'; end if;
  if distinct_matches <> n then raise exception 'Only one selection per match is allowed'; end if;
  if bad > 0 then raise exception 'Some selections are suspended or closed. Please review your slip.'; end if;
  if changed > 0 and not coalesce(_accept_changes, false) then raise exception 'ODDS_CHANGED: Odds have changed. Review your betslip or turn on Accept odds change.'; end if;
  cfg := public.payout_config();
  calc := public.calc_payout(_stake, prices, cfg);
  select balance into bal from public.wallets where user_id = uid for update;
  if bal is null then raise exception 'Wallet not found'; end if;
  if bal < _stake then raise exception 'Insufficient balance'; end if;
  update public.wallets set balance = balance - _stake, updated_at = now() where user_id = uid;
  loop
    code := 'KB' || lpad((floor(random()*1e10))::bigint::text, 10, '0');
    exit when not exists (select 1 from public.bets where bet_code = code);
  end loop;
  insert into public.bets(user_id, bet_type, stake, total_odds, potential_win, is_demo, bet_code, legs_count, gross_win, win_bonus, bonus_pct, tax, tax_rate, final_payout, payout_config, request_id)
  values (uid, case when n = 1 then 'single' else 'accumulator' end, _stake, (calc->>'total_odds')::numeric, (calc->>'payout')::numeric, false,
    code, n, (calc->>'gross')::numeric, (calc->>'bonus')::numeric, (calc->>'bonus_pct')::numeric, (calc->>'tax')::numeric, (calc->>'tax_rate')::numeric,
    (calc->>'payout')::numeric, cfg, _request_id)
  returning id into bid;
  insert into public.bet_legs(bet_id, match_id, market_id, odd_id, price, selection_label, market_name, match_label)
  select bid, m.id, k.id, o.id, o.price, o.label, k.name, ht.name || ' vs ' || at.name
  from public.odds o join public.markets k on k.id = o.market_id join public.matches m on m.id = k.match_id
  join public.teams ht on ht.id = m.home_team_id join public.teams at on at.id = m.away_team_id
  where o.id = any(_odd_ids);
  insert into public.transactions(user_id, type, amount, status, reference, provider, balance_after, note)
  values (uid, 'bet_stake', -_stake, 'successful', 'BET-' || bid::text, 'WALLET', bal - _stake, 'Stake for bet ' || code);
  return bid;
end $$;

create or replace function public._evaluate_bet(_bet_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare b public.bets; new_status public.bet_status; new_payout numeric; lost int; pend int; nonvoid int; won_prices numeric[]; delta numeric; newbal numeric; calc jsonb; cfg jsonb;
begin
  select * into b from public.bets where id = _bet_id for update;
  cfg := coalesce(b.payout_config, public.payout_config());
  select count(*) filter (where result='lost'), count(*) filter (where result='pending'), count(*) filter (where result='won'),
         array_agg(price) filter (where result='won')
    into lost, pend, nonvoid, won_prices from public.bet_legs where bet_id = _bet_id;
  if lost > 0 then new_status := 'lost'; new_payout := 0;
  elsif pend > 0 then new_status := 'pending'; new_payout := 0;
  elsif nonvoid = 0 then new_status := 'void'; new_payout := b.stake;
  else
    new_status := 'won';
    calc := public.calc_payout(b.stake, won_prices, cfg);
    new_payout := (calc->>'payout')::numeric;
    update public.bets set gross_win = (calc->>'gross')::numeric, win_bonus = (calc->>'bonus')::numeric, bonus_pct = (calc->>'bonus_pct')::numeric,
      tax = (calc->>'tax')::numeric, final_payout = new_payout where id = _bet_id;
  end if;
  delta := new_payout - b.payout;
  update public.bets set status = new_status, payout = new_payout,
    settled_at = case when new_status = 'pending' then null else now() end where id = _bet_id;
  if delta <> 0 then
    update public.wallets set balance = balance + delta, updated_at = now() where user_id = b.user_id returning balance into newbal;
    insert into public.transactions(user_id, type, amount, status, reference, provider, balance_after, note, processed_by)
    values (b.user_id,
      (case when delta < 0 then 'adjustment' when new_status = 'void' then 'bet_refund' else 'bet_win' end)::public.tx_type,
      delta, 'successful', 'SETTLE-' || _bet_id::text || '-' || extract(epoch from clock_timestamp())::text,
      'WALLET', newbal, case when delta < 0 then 'Settlement correction' else 'Bet settlement' end, auth.uid());
  end if;
end $$;
revoke execute on function public._evaluate_bet(uuid) from public, anon, authenticated;

create or replace function public.settle_market(_market_id uuid, _winning_odd_ids uuid[], _void boolean default false, _note text default null)
returns int language plpgsql security definer set search_path = public as $$
declare was_settled boolean; r record; cnt int := 0;
begin
  if not (public.is_staff(auth.uid()) or coalesce(auth.role(),'') = 'service_role') then raise exception 'Not authorized'; end if;
  select status = 'settled' into was_settled from public.markets where id = _market_id;
  if was_settled is null then raise exception 'Market not found'; end if;
  if not _void and coalesce(array_length(_winning_odd_ids,1),0) = 0 then raise exception 'Choose at least one winning selection or void the market'; end if;
  update public.odds set result = case when _void then 'void'::public.leg_result when id = any(_winning_odd_ids) then 'won'::public.leg_result else 'lost'::public.leg_result end, updated_at = now()
    where market_id = _market_id;
  update public.markets set status = 'settled' where id = _market_id;
  update public.bet_legs l set result = o.result from public.odds o where o.id = l.odd_id and l.market_id = _market_id;
  for r in select distinct bet_id from public.bet_legs where market_id = _market_id loop
    perform public._evaluate_bet(r.bet_id); cnt := cnt + 1;
  end loop;
  insert into public.settlements(market_id, winning_odd_ids, is_void, is_correction, bets_affected, note, settled_by)
  values (_market_id, coalesce(_winning_odd_ids,'{}'), _void, was_settled, cnt, _note, auth.uid());
  perform public.log_audit(case when was_settled then 'settlement_correction' else 'settle_market' end, 'markets', _market_id::text,
    jsonb_build_object('winning', _winning_odd_ids, 'void', _void, 'bets', cnt, 'note', _note));
  return cnt;
end $$;

create or replace function public.settle_match(_match_id uuid, _home integer, _away integer)
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare k record; win uuid[]; total int := 0; goals int := _home + _away; res text; line numeric; nm text;
begin
  if not (public.is_staff(auth.uid()) or coalesce(auth.role(),'') = 'service_role') then raise exception 'Not authorized'; end if;
  if _home < 0 or _away < 0 then raise exception 'Invalid score'; end if;
  res := case when _home > _away then '1' when _home < _away then '2' else 'X' end;
  update public.matches set home_score = _home, away_score = _away, status = 'finished', updated_at = now() where id = _match_id;
  for k in select id, name from public.markets where match_id = _match_id and status <> 'settled' loop
    win := null; nm := lower(trim(k.name));
    if nm in ('1x2','winner','match result','full time result') then
      select array_agg(id) into win from public.odds where market_id = k.id and (upper(label) = res
        or (res = '1' and lower(label) in ('home','home win')) or (res = '2' and lower(label) in ('away','away win')) or (res = 'X' and lower(label) = 'draw'));
    elsif nm = 'double chance' then
      select array_agg(id) into win from public.odds where market_id = k.id and upper(replace(label,' ','')) in
        (case when res in ('1','X') then '1X' end, case when res in ('X','2') then 'X2' end, case when res in ('1','2') then '12' end);
    elsif nm = 'correct score' then
      select array_agg(id) into win from public.odds where market_id = k.id and regexp_replace(label, '\s', '', 'g') in (_home || '-' || _away, _home || ':' || _away);
      if win is null then select array_agg(id) into win from public.odds where market_id = k.id and lower(label) in ('other','any other','any other score'); end if;
      if win is null then win := '{}'; end if;
    elsif nm like 'over/under %' then
      line := nullif(regexp_replace(nm, '[^0-9.]', '', 'g'), '')::numeric;
      if line is not null and line <> floor(line) then
        select array_agg(id) into win from public.odds where market_id = k.id and lower(label) like (case when goals > line then 'over%' else 'under%' end);
      end if;
    elsif nm in ('both teams to score','btts') then
      select array_agg(id) into win from public.odds where market_id = k.id and lower(label) = case when _home > 0 and _away > 0 then 'yes' else 'no' end;
    end if;
    if win is not null and coalesce(array_length(win,1),0) > 0 then
      total := total + public.settle_market(k.id, win, false, 'Auto from final score ' || _home || '-' || _away);
    elsif win is not null then
      update public.odds set result = 'lost', updated_at = now() where market_id = k.id;
      update public.markets set status = 'settled' where id = k.id;
      update public.bet_legs l set result = 'lost' where l.market_id = k.id;
      perform public._evaluate_bet(b.bet_id) from (select distinct bet_id from public.bet_legs where market_id = k.id) b;
      insert into public.settlements(market_id, winning_odd_ids, is_void, is_correction, bets_affected, note, settled_by)
      values (k.id, '{}', false, false, (select count(distinct bet_id) from public.bet_legs where market_id = k.id), 'Auto: no winning selection for ' || _home || '-' || _away, auth.uid());
    elsif nm = 'winner' then total := total + public.settle_market(k.id, '{}', true, 'Draw - void');
    end if;
  end loop;
  return total;
end $function$;

create or replace function public.void_match(_match_id uuid, _note text)
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare k record; total int := 0;
begin
  if not (public.is_staff(auth.uid()) or coalesce(auth.role(),'') = 'service_role') then raise exception 'Not authorized'; end if;
  update public.matches set status = 'cancelled', updated_at = now() where id = _match_id;
  for k in select id from public.markets where match_id = _match_id and status <> 'settled' loop
    total := total + public.settle_market(k.id, '{}', true, _note);
  end loop;
  return total;
end $function$;
revoke all on function public.void_match(uuid,text) from anon;

create or replace function public.demo_deposit(_amount numeric)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Weka salio kupitia msimamizi (admin).';
end $$;

create or replace function public.admin_adjust_wallet(_user_id uuid, _amount numeric, _note text)
returns void language plpgsql security definer set search_path = public as $$
declare newbal numeric;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Not authorized'; end if;
  if _amount = 0 or _note is null or length(trim(_note)) < 3 then raise exception 'Amount and a reason are required'; end if;
  update public.wallets set balance = balance + _amount, updated_at = now() where user_id = _user_id returning balance into newbal;
  if newbal is null then raise exception 'Wallet not found'; end if;
  insert into public.transactions(user_id, type, amount, status, reference, provider, balance_after, note, processed_by)
  values (_user_id, (case when _amount > 0 then 'deposit' else 'adjustment' end)::public.tx_type, _amount, 'successful', 'ADJ-' || gen_random_uuid()::text, 'ADMIN', newbal, _note, auth.uid());
  perform public.log_audit('wallet_adjustment', 'wallets', _user_id::text, jsonb_build_object('amount', _amount, 'note', _note));
end $$;

create or replace function public.admin_set_user_status(_user_id uuid, _status text, _reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Not authorized'; end if;
  if _status not in ('active','suspended') then raise exception 'Invalid status'; end if;
  if _user_id = auth.uid() then raise exception 'You cannot change your own status'; end if;
  update public.profiles set status = _status, status_reason = _reason, updated_at = now() where id = _user_id;
  perform public.log_audit(case when _status='suspended' then 'user_suspended' else 'user_reactivated' end, 'profiles', _user_id::text, jsonb_build_object('reason', _reason));
end $$;

create or replace function public.admin_set_role(_user_id uuid, _role public.app_role, _grant boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Not authorized'; end if;
  if _user_id = auth.uid() and _role = 'admin' and not _grant then raise exception 'You cannot remove your own admin role'; end if;
  if _grant then insert into public.user_roles(user_id, role) values (_user_id, _role) on conflict do nothing;
  else delete from public.user_roles where user_id = _user_id and role = _role; end if;
end $$;

create or replace function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  if not public.is_staff(auth.uid()) then raise exception 'Not authorized'; end if;
  select jsonb_build_object(
    'total_users', (select count(*) from public.profiles),
    'active_users', (select count(distinct user_id) from public.bets where placed_at > now() - interval '30 days'),
    'suspended_users', (select count(*) from public.profiles where status = 'suspended'),
    'total_matches', (select count(*) from public.matches),
    'live_matches', (select count(*) from public.matches where status = 'live'),
    'upcoming_matches', (select count(*) from public.matches where status = 'upcoming'),
    'pending_bets', (select count(*) from public.bets where status = 'pending'),
    'won_bets', (select count(*) from public.bets where status = 'won'),
    'lost_bets', (select count(*) from public.bets where status = 'lost'),
    'total_stakes', (select coalesce(sum(stake),0) from public.bets),
    'settled_stakes', (select coalesce(sum(stake),0) from public.bets where status <> 'pending'),
    'total_payouts', (select coalesce(sum(payout),0) from public.bets),
    'total_deposits', (select coalesce(sum(amount),0) from public.transactions where type='deposit' and status='successful'),
    'pending_transactions', (select count(*) from public.transactions where status='pending'),
    'successful_withdrawals', (select coalesce(-sum(amount),0) from public.transactions where type='withdrawal' and status='successful'),
    'pending_withdrawals', (select count(*) from public.withdrawals where status='pending'),
    'wallet_liability', (select coalesce(sum(balance),0) from public.wallets),
    'ledger_total', (select coalesce(sum(amount),0) from public.transactions where status in ('successful','pending')),
    'daily', (select coalesce(jsonb_agg(d order by d.day), '[]'::jsonb) from (
        select to_char(g.day,'YYYY-MM-DD') as day,
          (select coalesce(sum(stake),0) from public.bets b where b.placed_at::date = g.day) as stakes,
          (select coalesce(sum(payout),0) from public.bets b where b.settled_at::date = g.day) as payouts,
          (select count(*) from public.bets b where b.placed_at::date = g.day) as bets
        from generate_series((now() - interval '13 days')::date, now()::date, interval '1 day') as g(day)) d)
  ) into res;
  return res;
end $$;

create or replace function public.create_booking_code(_odd_ids uuid[], _save boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare booking_code text; n int := coalesce(array_length(_odd_ids,1),0);
begin
 if n = 0 or n > 20 then raise exception 'Select between 1 and 20 selections'; end if;
 if _save and auth.uid() is null then raise exception 'Log in to save your betslip'; end if;
 if (select count(*) from public.odds where id = any(_odd_ids)) <> n then raise exception 'Some selections are no longer available'; end if;
 loop
  booking_code := upper(substr(md5(gen_random_uuid()::text), 1, 7));
  exit when not exists (select 1 from public.booking_codes b where b.code = booking_code);
 end loop;
 insert into public.booking_codes(code, odd_ids, created_by, saved) values (booking_code, _odd_ids, auth.uid(), coalesce(_save,false));
 return booking_code;
end $$;

create or replace function public.get_booking(_code text)
returns table(odd_id uuid, match_id uuid, match_label text, market_name text, label text, price numeric)
language sql stable security definer set search_path = public as $$
  select o.id, m.id, ht.name || ' vs ' || at.name, k.name, o.label, o.price
  from public.booking_codes b
  join public.odds o on o.id = any(b.odd_ids)
  join public.markets k on k.id = o.market_id
  join public.matches m on m.id = k.match_id
  join public.teams ht on ht.id = m.home_team_id join public.teams at on at.id = m.away_team_id
  where b.code = upper(trim(_code)) and k.status = 'open' and m.published and m.status in ('upcoming','live') and o.result = 'pending'
$$;

create or replace function public.create_winning_receipt_share(_bet_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare share_token uuid;
begin
 if auth.uid() is null or not exists (select 1 from public.bets where id = _bet_id and user_id = auth.uid() and status = 'won') then
  raise exception 'Only your winning bets can be shared';
 end if;
 insert into public.winning_receipt_shares(bet_id) values (_bet_id)
 on conflict (bet_id) do update set bet_id = excluded.bet_id returning token into share_token;
 return share_token;
end $$;

create or replace function public.get_winning_receipt_share(_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
 select jsonb_build_object(
 'bet_code', b.bet_code, 'status', b.status, 'stake', b.stake, 'total_odds', b.total_odds,
 'legs_count', b.legs_count, 'gross_win', b.gross_win, 'win_bonus', b.win_bonus,
 'bonus_pct', b.bonus_pct, 'tax', b.tax, 'tax_rate', b.tax_rate, 'payout', b.payout,
 'settled_at', b.settled_at,
 'legs', coalesce((select jsonb_agg(jsonb_build_object('match_label', l.match_label,
 'market_name', l.market_name, 'selection_label', l.selection_label, 'price', l.price,
 'result', l.result, 'home_score', m.home_score, 'away_score', m.away_score) order by l.id)
 from public.bet_legs l left join public.matches m on m.id = l.match_id where l.bet_id = b.id), '[]'::jsonb))
 from public.winning_receipt_shares s join public.bets b on b.id = s.bet_id
 where s.token = _token and b.status = 'won';
$$;

revoke execute on function public.settle_market(uuid, uuid[], boolean, text), public.settle_match(uuid,int,int),
  public.demo_deposit(numeric), public.admin_adjust_wallet(uuid,numeric,text), public.admin_set_user_status(uuid,text,text),
  public.admin_set_role(uuid,public.app_role,boolean), public.admin_stats(), public.place_bet_v2(uuid[], numeric, numeric[], boolean, uuid),
  public.create_winning_receipt_share(uuid) from public, anon;
grant execute on function public.settle_market(uuid, uuid[], boolean, text), public.settle_match(uuid,int,int),
  public.demo_deposit(numeric), public.admin_adjust_wallet(uuid,numeric,text), public.admin_set_user_status(uuid,text,text),
  public.admin_set_role(uuid,public.app_role,boolean), public.admin_stats(), public.place_bet_v2(uuid[], numeric, numeric[], boolean, uuid),
  public.create_winning_receipt_share(uuid) to authenticated;
grant execute on function public.calc_payout(numeric, numeric[], jsonb) to anon, authenticated;
grant execute on function public.create_booking_code(uuid[], boolean), public.get_booking(text) to anon, authenticated;
revoke all on function public.get_winning_receipt_share(uuid) from public;
grant execute on function public.get_winning_receipt_share(uuid) to anon, authenticated, service_role;