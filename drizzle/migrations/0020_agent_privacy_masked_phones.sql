CREATE OR REPLACE FUNCTION public.agent_report_details(_agent_id uuid DEFAULT NULL::uuid, _from timestamp with time zone DEFAULT NULL::timestamp with time zone, _to timestamp with time zone DEFAULT NULL::timestamp with time zone)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE aid uuid; is_admin boolean;
BEGIN
  is_admin := public.has_role(auth.uid(),'admin');
  IF is_admin THEN aid:=_agent_id; ELSE aid:=auth.uid(); IF aid IS NULL OR NOT EXISTS(SELECT 1 FROM public.agents WHERE user_id=aid AND status='active') OR (_agent_id IS NOT NULL AND _agent_id<>aid) THEN RAISE EXCEPTION 'Forbidden'; END IF; END IF;
  RETURN jsonb_build_object(
    'referrals',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (
      SELECT r.user_id,r.agent_id,r.promo_code,
        CASE WHEN is_admin THEN p.phone ELSE left(p.phone,2)||'xxxx'||right(p.phone,3) END AS phone,
        r.created_at,
        CASE WHEN is_admin THEN coalesce(sum(t.amount) FILTER(WHERE t.status='successful'),0) END AS deposit_total,
        count(t.id) FILTER(WHERE t.status='successful') deposit_count
      FROM public.referral_attributions r JOIN public.profiles p ON p.id=r.user_id
      LEFT JOIN public.transactions t ON t.user_id=r.user_id AND t.type='deposit'
      WHERE (aid IS NULL OR r.agent_id=aid) AND (_from IS NULL OR r.created_at>=_from) AND (_to IS NULL OR r.created_at<_to)
      GROUP BY r.user_id,r.agent_id,r.promo_code,p.phone,r.created_at ORDER BY r.created_at DESC) x),'[]'::jsonb),
    'deposits',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (
      SELECT t.id,t.reference,t.user_id,r.agent_id,r.promo_code,
        CASE WHEN is_admin THEN p.phone ELSE left(p.phone,2)||'xxxx'||right(p.phone,3) END AS phone,
        CASE WHEN is_admin THEN t.amount END AS amount,
        t.status,t.updated_at,c.id commission_id,c.amount commission,c.commission_pct,c.status commission_status,c.note
      FROM public.transactions t JOIN public.referral_attributions r ON r.user_id=t.user_id JOIN public.profiles p ON p.id=t.user_id
      LEFT JOIN public.agent_commissions c ON c.transaction_id=t.id
      WHERE t.type='deposit' AND (aid IS NULL OR r.agent_id=aid) AND (_from IS NULL OR t.updated_at>=_from) AND (_to IS NULL OR t.updated_at<_to)
      ORDER BY t.updated_at DESC) x),'[]'::jsonb),
    'payouts',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (
      SELECT id,agent_id,amount,note,created_at FROM public.commission_payouts
      WHERE (aid IS NULL OR agent_id=aid) AND (_from IS NULL OR created_at>=_from) AND (_to IS NULL OR created_at<_to)
      ORDER BY created_at DESC) x),'[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.my_agent_dashboard()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare ag public.agents;
begin
  select * into ag from public.agents where user_id = auth.uid() and status = 'active';
  if ag.user_id is null then return null; end if;
  return jsonb_build_object(
    'agent', jsonb_build_object('user_id', ag.user_id, 'promo_code', ag.promo_code,
      'commission_pct', ag.commission_pct, 'created_at', ag.created_at),
    'registrations', (select count(*) from public.referral_attributions r where r.agent_id = ag.user_id),
    'depositing_users', (select count(distinct t.user_id) from public.transactions t
      join public.referral_attributions r on r.user_id = t.user_id
      where r.agent_id = ag.user_id and t.type = 'deposit' and t.status = 'successful'),
    'commission_today', (select coalesce(sum(c.amount),0) from public.agent_commissions c
      where c.agent_id = ag.user_id and c.created_at >= date_trunc('day', now())),
    'commission_week', (select coalesce(sum(c.amount),0) from public.agent_commissions c
      where c.agent_id = ag.user_id and c.created_at >= date_trunc('week', now())),
    'commission_month', (select coalesce(sum(c.amount),0) from public.agent_commissions c
      where c.agent_id = ag.user_id and c.created_at >= date_trunc('month', now())),
    'commission_pending', (select coalesce(sum(c.amount) filter (where c.status='pending'),0) from public.agent_commissions c where c.agent_id = ag.user_id),
    'commission_approved', (select coalesce(sum(c.amount) filter (where c.status='approved'),0) from public.agent_commissions c where c.agent_id = ag.user_id),
    'commission_paid', (select coalesce(sum(c.amount) filter (where c.status='paid'),0) from public.agent_commissions c where c.agent_id = ag.user_id),
    'referrals', coalesce((select jsonb_agg(row_to_json(r2)::jsonb order by r2.created_at desc) from (
      select r.user_id, left(p.phone,2)||'xxxx'||right(p.phone,3) as phone, r.created_at,
        (select count(*) from public.transactions t
          where t.user_id = r.user_id and t.type = 'deposit' and t.status = 'successful') as deposit_count
      from public.referral_attributions r join public.profiles p on p.id = r.user_id
      where r.agent_id = ag.user_id limit 200) r2), '[]'::jsonb),
    'commissions', coalesce((select jsonb_agg(row_to_json(c2)::jsonb order by c2.created_at desc) from (
      select c.id, c.commission_pct, c.amount, c.status, c.created_at, left(p.phone,2)||'xxxx'||right(p.phone,3) as phone
      from public.agent_commissions c join public.profiles p on p.id = c.user_id
      where c.agent_id = ag.user_id limit 200) c2), '[]'::jsonb)
  );
end $function$;