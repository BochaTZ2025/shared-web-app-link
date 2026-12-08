ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS commission_reset_at timestamptz;

CREATE OR REPLACE FUNCTION public.admin_reset_agent_commission(_user_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
 UPDATE public.agents SET commission_reset_at=now(), updated_at=now() WHERE user_id=_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Agent not found'; END IF;
 PERFORM public.log_audit('agent_commission_reset','agents',_user_id::text,jsonb_build_object('reset_at',now()));
END $$;
REVOKE ALL ON FUNCTION public.admin_reset_agent_commission(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_agent_commission(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_agents() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$ BEGIN
 if not public.has_role(auth.uid(),'admin') then raise exception 'Forbidden'; end if;
 return coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (select a.user_id,a.promo_code,a.commission_pct,a.status,a.created_at,a.commission_reset_at,p.phone,p.full_name,
 (select count(*) from public.referral_attributions r where r.agent_id=a.user_id) registrations,
 (select count(distinct t.user_id) from public.transactions t join public.referral_attributions r on r.user_id=t.user_id where r.agent_id=a.user_id and t.type='deposit' and t.status='successful') depositing_users,
 (select coalesce(sum(t.amount),0) from public.transactions t join public.referral_attributions r on r.user_id=t.user_id where r.agent_id=a.user_id and t.type='deposit' and t.status='successful') deposit_total,
 (select coalesce(sum(c.amount) filter(where c.status='pending'),0) from public.agent_commissions c where c.agent_id=a.user_id and c.created_at>=coalesce(a.commission_reset_at,'-infinity')) commission_pending,
 (select coalesce(sum(c.amount) filter(where c.status='approved'),0) from public.agent_commissions c where c.agent_id=a.user_id and c.created_at>=coalesce(a.commission_reset_at,'-infinity')) commission_approved,
 (select coalesce(sum(c.amount) filter(where c.status='paid'),0) from public.agent_commissions c where c.agent_id=a.user_id and c.created_at>=coalesce(a.commission_reset_at,'-infinity')) commission_paid,
 (select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id=a.user_id and c.created_at>=coalesce(a.commission_reset_at,'-infinity')) commission_total from public.agents a join public.profiles p on p.id=a.user_id) x),'[]'::jsonb); END $function$;

CREATE OR REPLACE FUNCTION public.my_agent_dashboard() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$ declare ag public.agents; since timestamptz; begin
select * into ag from public.agents where user_id=auth.uid() and status='active'; if ag.user_id is null then return null; end if;
since:=coalesce(ag.commission_reset_at,'-infinity');
return jsonb_build_object('agent',jsonb_build_object('user_id',ag.user_id,'promo_code',ag.promo_code,'commission_pct',ag.commission_pct,'created_at',ag.created_at,'commission_reset_at',ag.commission_reset_at),
'registrations',(select count(*) from public.referral_attributions r where r.agent_id=ag.user_id),
'depositing_users',(select count(distinct t.user_id) from public.transactions t join public.referral_attributions r on r.user_id=t.user_id where r.agent_id=ag.user_id and t.type='deposit' and t.status='successful'),
'commission_today',(select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=greatest(since,date_trunc('day',now()))),
'commission_week',(select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=greatest(since,date_trunc('week',now()))),
'commission_month',(select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=greatest(since,date_trunc('month',now()))),
'commission_pending',(select coalesce(sum(c.amount) filter(where c.status='pending'),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=since),
'commission_approved',(select coalesce(sum(c.amount) filter(where c.status='approved'),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=since),
'commission_paid',(select coalesce(sum(c.amount) filter(where c.status='paid'),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=since),
'referrals',coalesce((select jsonb_agg(row_to_json(r2)::jsonb order by r2.created_at desc) from (select r.user_id,left(p.phone,2)||'xxxx'||right(p.phone,3) phone,r.created_at,(select count(*) from public.transactions t where t.user_id=r.user_id and t.type='deposit' and t.status='successful') deposit_count from public.referral_attributions r join public.profiles p on p.id=r.user_id where r.agent_id=ag.user_id limit 200) r2),'[]'::jsonb),
'commissions',coalesce((select jsonb_agg(row_to_json(c2)::jsonb order by c2.created_at desc) from (select c.id,c.commission_pct,c.amount,c.status,c.created_at,left(p.phone,2)||'xxxx'||right(p.phone,3) phone from public.agent_commissions c join public.profiles p on p.id=c.user_id where c.agent_id=ag.user_id and c.created_at>=since limit 200) c2),'[]'::jsonb)); end $function$;