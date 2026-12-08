CREATE OR REPLACE FUNCTION public.get_winning_receipt_share(_token uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
select jsonb_build_object(
'bet_code',b.bet_code,'status',b.status,'stake',b.stake,'total_odds',b.total_odds,
'legs_count',b.legs_count,'gross_win',b.gross_win,'win_bonus',b.win_bonus,
'bonus_pct',b.bonus_pct,'tax',b.tax,'tax_rate',b.tax_rate,'payout',b.payout,
'placed_at',b.placed_at,'settled_at',b.settled_at,
'legs',coalesce((select jsonb_agg(jsonb_build_object('match_label',l.match_label,
'market_name',l.market_name,'selection_label',l.selection_label,'price',l.price,
'result',l.result,'home_score',m.home_score,'away_score',m.away_score) order by l.id)
from public.bet_legs l left join public.matches m on m.id=l.match_id where l.bet_id=b.id),'[]'::jsonb))
from public.winning_receipt_shares s join public.bets b on b.id=s.bet_id
where s.token=_token and b.status='won';
$function$;
REVOKE ALL ON FUNCTION public.get_winning_receipt_share(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_winning_receipt_share(uuid) TO anon,authenticated,service_role;