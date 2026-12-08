CREATE TABLE public.agents(user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,promo_code text NOT NULL UNIQUE CHECK(promo_code=upper(promo_code) AND length(promo_code) BETWEEN 3 AND 20),commission_pct numeric NOT NULL DEFAULT 5 CHECK(commission_pct BETWEEN 0 AND 100),status text NOT NULL DEFAULT 'active' CHECK(status IN('active','suspended')),created_by uuid,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.agents TO authenticated; GRANT ALL ON public.agents TO service_role; ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
CREATE POLICY agents_select_own ON public.agents FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TABLE public.referral_attributions(user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,agent_id uuid NOT NULL REFERENCES public.agents(user_id),promo_code text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),first_successful_deposit_id uuid REFERENCES public.transactions(id));
GRANT SELECT ON public.referral_attributions TO authenticated; GRANT ALL ON public.referral_attributions TO service_role; ALTER TABLE public.referral_attributions ENABLE ROW LEVEL SECURITY;
CREATE POLICY referral_select_scoped ON public.referral_attributions FOR SELECT TO authenticated USING(user_id=auth.uid() OR agent_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TABLE public.agent_commissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),agent_id uuid NOT NULL REFERENCES public.agents(user_id),user_id uuid NOT NULL,transaction_id uuid NOT NULL UNIQUE REFERENCES public.transactions(id),deposit_amount numeric NOT NULL,commission_pct numeric NOT NULL,amount numeric NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','approved','paid','rejected')),note text,reviewed_by uuid,reviewed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.agent_commissions TO authenticated; GRANT ALL ON public.agent_commissions TO service_role; ALTER TABLE public.agent_commissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY commissions_select_scoped ON public.agent_commissions FOR SELECT TO authenticated USING(agent_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TABLE public.commission_payouts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),agent_id uuid NOT NULL REFERENCES public.agents(user_id),amount numeric NOT NULL,period_start date,period_end date,status text NOT NULL DEFAULT 'paid' CHECK(status IN('paid','cancelled')),paid_by uuid,note text,created_at timestamptz NOT NULL DEFAULT now(),commission_id uuid REFERENCES public.agent_commissions(id));
GRANT SELECT ON public.commission_payouts TO authenticated; GRANT ALL ON public.commission_payouts TO service_role; ALTER TABLE public.commission_payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY payouts_select_scoped ON public.commission_payouts FOR SELECT TO authenticated USING(agent_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE UNIQUE INDEX commission_payout_once ON public.commission_payouts(commission_id) WHERE commission_id IS NOT NULL;
CREATE TABLE public.commission_audit_logs(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid,action text NOT NULL,entity text NOT NULL,entity_id text,details jsonb,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.commission_audit_logs TO authenticated; GRANT ALL ON public.commission_audit_logs TO service_role; ALTER TABLE public.commission_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY commission_audit_admin_only ON public.commission_audit_logs FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.check_promo_code(_code text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.agents WHERE promo_code=upper(trim(_code)) AND status='active') $$;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare pc text; ag public.agents;
begin
 insert into public.profiles(id,full_name,phone,email) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name'),new.raw_user_meta_data->>'phone',new.email);
 insert into public.user_roles(user_id,role) values(new.id,'user');
 insert into public.wallets(user_id,balance,is_demo) values(new.id,0,false);
 pc:=upper(trim(coalesce(new.raw_user_meta_data->>'promo_code','')));
 if pc<>'' then select * into ag from public.agents where promo_code=pc and status='active'; if ag.user_id is not null and ag.user_id<>new.id then insert into public.referral_attributions(user_id,agent_id,promo_code) values(new.id,ag.user_id,pc) on conflict do nothing; end if; end if;
 return new;
end $$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.validate_signup_promo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF trim(coalesce(NEW.raw_user_meta_data->>'promo_code','')) <> '' AND NOT public.check_promo_code(NEW.raw_user_meta_data->>'promo_code') THEN RAISE EXCEPTION 'Promo code si sahihi au imesitishwa'; END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.validate_signup_promo() FROM public,anon,authenticated;
CREATE TRIGGER validate_signup_promo BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.validate_signup_promo();
CREATE OR REPLACE FUNCTION public.trg_deposit_commission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ra public.referral_attributions; ag public.agents;
BEGIN
 IF NEW.type<>'deposit' THEN RETURN NEW; END IF;
 IF NEW.status IN('failed','reversed') THEN UPDATE public.agent_commissions SET status='rejected',note='Deposit failed or reversed' WHERE transaction_id=NEW.id AND status<>'paid'; RETURN NEW; END IF;
 IF NEW.status<>'successful' OR NEW.amount<=0 THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF OLD.status='successful' THEN RETURN NEW; END IF; END IF;
 SELECT * INTO ra FROM public.referral_attributions WHERE user_id=NEW.user_id FOR UPDATE;
 IF ra.user_id IS NULL OR ra.first_successful_deposit_id IS NOT NULL THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.transactions t WHERE t.user_id=NEW.user_id AND t.type='deposit' AND t.status='successful' AND t.id<>NEW.id) OR EXISTS(SELECT 1 FROM public.agent_commissions c WHERE c.user_id=NEW.user_id) THEN
 UPDATE public.referral_attributions SET first_successful_deposit_id=coalesce((SELECT t.id FROM public.transactions t WHERE t.user_id=NEW.user_id AND t.type='deposit' AND t.status='successful' AND t.id<>NEW.id ORDER BY t.created_at,t.id LIMIT 1),(SELECT c.transaction_id FROM public.agent_commissions c WHERE c.user_id=NEW.user_id ORDER BY c.created_at,c.id LIMIT 1)) WHERE user_id=NEW.user_id; RETURN NEW; END IF;
 UPDATE public.referral_attributions SET first_successful_deposit_id=NEW.id WHERE user_id=NEW.user_id;
 SELECT * INTO ag FROM public.agents WHERE user_id=ra.agent_id AND status='active'; IF ag.user_id IS NULL OR ag.user_id=NEW.user_id THEN RETURN NEW; END IF;
 INSERT INTO public.agent_commissions(agent_id,user_id,transaction_id,deposit_amount,commission_pct,amount) VALUES(ag.user_id,NEW.user_id,NEW.id,NEW.amount,ag.commission_pct,round(NEW.amount*ag.commission_pct/100,2)) ON CONFLICT(transaction_id) DO NOTHING; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.trg_deposit_commission() FROM public,anon,authenticated;
CREATE TRIGGER trg_deposit_commission AFTER UPDATE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.trg_deposit_commission();
CREATE TRIGGER commission_on_insert AFTER INSERT ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.trg_deposit_commission();
CREATE OR REPLACE FUNCTION public.admin_upsert_agent(_user_id uuid,_promo_code text,_commission_pct numeric,_status text DEFAULT 'active') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 if not public.has_role(auth.uid(),'admin') then raise exception 'Forbidden'; end if;
 if not exists(select 1 from public.profiles where id=_user_id) then raise exception 'User haipo'; end if;
 if _status not in('active','suspended') then raise exception 'Status batili'; end if;
 insert into public.agents(user_id,promo_code,commission_pct,status,created_by,updated_at) values(_user_id,upper(trim(_promo_code)),_commission_pct,_status,auth.uid(),now()) on conflict(user_id) do update set promo_code=excluded.promo_code,commission_pct=excluded.commission_pct,status=excluded.status,updated_at=now();
 insert into public.commission_audit_logs(actor_id,action,entity,entity_id,details) values(auth.uid(),'upsert_agent','agents',_user_id::text,jsonb_build_object('promo_code',upper(trim(_promo_code)),'commission_pct',_commission_pct,'status',_status)); END $$;
CREATE OR REPLACE FUNCTION public.admin_list_agents() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
 if not public.has_role(auth.uid(),'admin') then raise exception 'Forbidden'; end if;
 return coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (select a.user_id,a.promo_code,a.commission_pct,a.status,a.created_at,p.phone,p.full_name,
 (select count(*) from public.referral_attributions r where r.agent_id=a.user_id) registrations,
 (select count(distinct t.user_id) from public.transactions t join public.referral_attributions r on r.user_id=t.user_id where r.agent_id=a.user_id and t.type='deposit' and t.status='successful') depositing_users,
 (select coalesce(sum(t.amount),0) from public.transactions t join public.referral_attributions r on r.user_id=t.user_id where r.agent_id=a.user_id and t.type='deposit' and t.status='successful') deposit_total,
 (select coalesce(sum(c.amount) filter(where c.status='pending'),0) from public.agent_commissions c where c.agent_id=a.user_id) commission_pending,
 (select coalesce(sum(c.amount) filter(where c.status='approved'),0) from public.agent_commissions c where c.agent_id=a.user_id) commission_approved,
 (select coalesce(sum(c.amount) filter(where c.status='paid'),0) from public.agent_commissions c where c.agent_id=a.user_id) commission_paid,
 (select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id=a.user_id) commission_total from public.agents a join public.profiles p on p.id=a.user_id) x),'[]'::jsonb); END $$;
CREATE OR REPLACE FUNCTION public.admin_set_commission_status(_id uuid,_status text,_note text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE c public.agent_commissions; tx public.transactions; BEGIN
IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
SELECT * INTO c FROM public.agent_commissions WHERE id=_id FOR UPDATE; IF c.id IS NULL THEN RAISE EXCEPTION 'Commission haipo'; END IF;
IF c.status=_status THEN RETURN; END IF;
IF c.status='paid' OR NOT ((c.status='pending' AND _status IN ('approved','rejected')) OR (c.status='approved' AND _status IN ('paid','rejected'))) THEN RAISE EXCEPTION 'Invalid commission transition'; END IF;
SELECT * INTO tx FROM public.transactions WHERE id=c.transaction_id FOR UPDATE;
IF _status IN ('approved','paid') AND (tx.status <> 'successful' OR tx.type <> 'deposit' OR tx.amount <> c.deposit_amount) THEN RAISE EXCEPTION 'Deposit haijathibitishwa'; END IF;
IF length(trim(coalesce(_note,'')))<3 THEN RAISE EXCEPTION 'Weka ushahidi au sababu'; END IF;
UPDATE public.agent_commissions SET status=_status,note=_note,reviewed_by=auth.uid(),reviewed_at=now() WHERE id=_id;
IF _status='paid' THEN INSERT INTO public.commission_payouts(agent_id,amount,paid_by,note,commission_id) VALUES(c.agent_id,c.amount,auth.uid(),_note,c.id); END IF;
INSERT INTO public.commission_audit_logs(actor_id,action,entity,entity_id,details) VALUES(auth.uid(),'commission_'||_status,'agent_commissions',_id::text,jsonb_build_object('from',c.status,'to',_status,'amount',c.amount,'note',_note)); END $$;
CREATE OR REPLACE FUNCTION public.agent_report_details(_agent_id uuid DEFAULT NULL,_from timestamptz DEFAULT NULL,_to timestamptz DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ DECLARE aid uuid; is_admin boolean; BEGIN
is_admin:=public.has_role(auth.uid(),'admin'); IF is_admin THEN aid:=_agent_id; ELSE aid:=auth.uid(); IF aid IS NULL OR NOT EXISTS(SELECT 1 FROM public.agents WHERE user_id=aid AND status='active') OR (_agent_id IS NOT NULL AND _agent_id<>aid) THEN RAISE EXCEPTION 'Forbidden'; END IF; END IF;
RETURN jsonb_build_object(
'referrals',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT r.user_id,r.agent_id,r.promo_code,CASE WHEN is_admin THEN p.phone ELSE left(p.phone,2)||'xxxx'||right(p.phone,3) END phone,r.created_at,CASE WHEN is_admin THEN coalesce(sum(t.amount) FILTER(WHERE t.status='successful'),0) END deposit_total,count(t.id) FILTER(WHERE t.status='successful') deposit_count FROM public.referral_attributions r JOIN public.profiles p ON p.id=r.user_id LEFT JOIN public.transactions t ON t.user_id=r.user_id AND t.type='deposit' WHERE (aid IS NULL OR r.agent_id=aid) AND (_from IS NULL OR r.created_at>=_from) AND (_to IS NULL OR r.created_at<_to) GROUP BY r.user_id,r.agent_id,r.promo_code,p.phone,r.created_at ORDER BY r.created_at DESC) x),'[]'::jsonb),
'deposits',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT t.id,t.reference,t.user_id,r.agent_id,r.promo_code,CASE WHEN is_admin THEN p.phone ELSE left(p.phone,2)||'xxxx'||right(p.phone,3) END phone,CASE WHEN is_admin THEN t.amount END amount,t.status,t.updated_at,c.id commission_id,c.amount commission,c.commission_pct,c.status commission_status,c.note FROM public.transactions t JOIN public.referral_attributions r ON r.user_id=t.user_id JOIN public.profiles p ON p.id=t.user_id LEFT JOIN public.agent_commissions c ON c.transaction_id=t.id WHERE t.type='deposit' AND (aid IS NULL OR r.agent_id=aid) AND (_from IS NULL OR t.updated_at>=_from) AND (_to IS NULL OR t.updated_at<_to) ORDER BY t.updated_at DESC) x),'[]'::jsonb),
'payouts',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT id,agent_id,amount,note,created_at FROM public.commission_payouts WHERE (aid IS NULL OR agent_id=aid) AND (_from IS NULL OR created_at>=_from) AND (_to IS NULL OR created_at<_to) ORDER BY created_at DESC) x),'[]'::jsonb)); END $$;
CREATE OR REPLACE FUNCTION public.my_agent_dashboard() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ declare ag public.agents; begin
select * into ag from public.agents where user_id=auth.uid() and status='active'; if ag.user_id is null then return null; end if;
return jsonb_build_object('agent',jsonb_build_object('user_id',ag.user_id,'promo_code',ag.promo_code,'commission_pct',ag.commission_pct,'created_at',ag.created_at),
'registrations',(select count(*) from public.referral_attributions r where r.agent_id=ag.user_id),
'depositing_users',(select count(distinct t.user_id) from public.transactions t join public.referral_attributions r on r.user_id=t.user_id where r.agent_id=ag.user_id and t.type='deposit' and t.status='successful'),
'commission_today',(select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=date_trunc('day',now())),
'commission_week',(select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=date_trunc('week',now())),
'commission_month',(select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id=ag.user_id and c.created_at>=date_trunc('month',now())),
'commission_pending',(select coalesce(sum(c.amount) filter(where c.status='pending'),0) from public.agent_commissions c where c.agent_id=ag.user_id),
'commission_approved',(select coalesce(sum(c.amount) filter(where c.status='approved'),0) from public.agent_commissions c where c.agent_id=ag.user_id),
'commission_paid',(select coalesce(sum(c.amount) filter(where c.status='paid'),0) from public.agent_commissions c where c.agent_id=ag.user_id),
'referrals',coalesce((select jsonb_agg(row_to_json(r2)::jsonb order by r2.created_at desc) from (select r.user_id,left(p.phone,2)||'xxxx'||right(p.phone,3) phone,r.created_at,(select count(*) from public.transactions t where t.user_id=r.user_id and t.type='deposit' and t.status='successful') deposit_count from public.referral_attributions r join public.profiles p on p.id=r.user_id where r.agent_id=ag.user_id limit 200) r2),'[]'::jsonb),
'commissions',coalesce((select jsonb_agg(row_to_json(c2)::jsonb order by c2.created_at desc) from (select c.id,c.commission_pct,c.amount,c.status,c.created_at,left(p.phone,2)||'xxxx'||right(p.phone,3) phone from public.agent_commissions c join public.profiles p on p.id=c.user_id where c.agent_id=ag.user_id limit 200) c2),'[]'::jsonb)); end $$;
REVOKE ALL ON FUNCTION public.admin_upsert_agent(uuid,text,numeric,text),public.admin_list_agents(),public.admin_set_commission_status(uuid,text,text),public.agent_report_details(uuid,timestamptz,timestamptz),public.my_agent_dashboard() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_agent(uuid,text,numeric,text),public.admin_list_agents(),public.admin_set_commission_status(uuid,text,text),public.agent_report_details(uuid,timestamptz,timestamptz),public.my_agent_dashboard() TO authenticated;