-- SPORTWIN BET Agent Promo Code & Commission System

CREATE TABLE public.agents (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  promo_code text NOT NULL UNIQUE CHECK (promo_code = upper(promo_code) AND length(promo_code) BETWEEN 3 AND 20),
  commission_pct numeric NOT NULL DEFAULT 5 CHECK (commission_pct >= 0 AND commission_pct <= 100),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.agents TO authenticated;
GRANT ALL ON public.agents TO service_role;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
CREATE POLICY agents_select_own ON public.agents FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.referral_attributions (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.agents(user_id),
  promo_code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.referral_attributions TO authenticated;
GRANT ALL ON public.referral_attributions TO service_role;
ALTER TABLE public.referral_attributions ENABLE ROW LEVEL SECURITY;
CREATE POLICY referral_select_scoped ON public.referral_attributions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR agent_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.agent_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.agents(user_id),
  user_id uuid NOT NULL,
  transaction_id uuid NOT NULL UNIQUE REFERENCES public.transactions(id),
  deposit_amount numeric NOT NULL,
  commission_pct numeric NOT NULL,
  amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','paid','rejected')),
  note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.agent_commissions TO authenticated;
GRANT ALL ON public.agent_commissions TO service_role;
ALTER TABLE public.agent_commissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY commissions_select_scoped ON public.agent_commissions FOR SELECT TO authenticated
  USING (agent_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.commission_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.agents(user_id),
  amount numeric NOT NULL,
  period_start date,
  period_end date,
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','cancelled')),
  paid_by uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.commission_payouts TO authenticated;
GRANT ALL ON public.commission_payouts TO service_role;
ALTER TABLE public.commission_payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY payouts_select_scoped ON public.commission_payouts FOR SELECT TO authenticated
  USING (agent_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.commission_audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.commission_audit_logs TO authenticated;
GRANT ALL ON public.commission_audit_logs TO service_role;
ALTER TABLE public.commission_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY commission_audit_admin_only ON public.commission_audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

-- Promo code validation for the signup form (returns only a boolean)
CREATE OR REPLACE FUNCTION public.check_promo_code(_code text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.agents
    WHERE promo_code = upper(trim(_code)) AND status = 'active'
  )
$$;

-- Signup trigger: attach referral when a valid promo code is supplied
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare pc text; ag public.agents;
begin
  insert into public.profiles(id, full_name, phone, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.raw_user_meta_data->>'phone', new.email);
  insert into public.user_roles(user_id, role) values (new.id, 'user');
  if new.email = '255661672880@sportwin.app' then
    insert into public.user_roles(user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  insert into public.wallets(user_id, balance, is_demo) values (new.id, 0, false);
  pc := upper(trim(coalesce(new.raw_user_meta_data->>'promo_code','')));
  if pc <> '' then
    select * into ag from public.agents where promo_code = pc and status = 'active';
    if ag.user_id is not null and ag.user_id <> new.id then
      insert into public.referral_attributions(user_id, agent_id, promo_code)
      values (new.id, ag.user_id, pc) on conflict do nothing;
    end if;
  end if;
  return new;
end $$;

-- Commission trigger: exactly one commission per successful deposit
CREATE OR REPLACE FUNCTION public.trg_deposit_commission()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare ra public.referral_attributions; ag public.agents;
begin
  if new.type <> 'deposit' or new.status <> 'successful' or old.status = 'successful' then
    return new;
  end if;
  select * into ra from public.referral_attributions where user_id = new.user_id;
  if ra.user_id is null then return new; end if;
  select * into ag from public.agents where user_id = ra.agent_id and status = 'active';
  if ag.user_id is null or ag.user_id = new.user_id then return new; end if;
  insert into public.agent_commissions(agent_id, user_id, transaction_id, deposit_amount, commission_pct, amount)
  values (ag.user_id, new.user_id, new.id, new.amount, ag.commission_pct, round(new.amount * ag.commission_pct / 100, 2))
  on conflict (transaction_id) do nothing;
  return new;
end $$;

CREATE TRIGGER trg_deposit_commission
AFTER UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.trg_deposit_commission();

-- Admin: create or update an agent
CREATE OR REPLACE FUNCTION public.admin_upsert_agent(_user_id uuid, _promo_code text, _commission_pct numeric, _status text DEFAULT 'active')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Forbidden'; end if;
  if not exists (select 1 from public.profiles where id = _user_id) then raise exception 'User haipo'; end if;
  if _status not in ('active','suspended') then raise exception 'Status batili'; end if;
  insert into public.agents(user_id, promo_code, commission_pct, status, created_by, updated_at)
  values (_user_id, upper(trim(_promo_code)), _commission_pct, _status, auth.uid(), now())
  on conflict (user_id) do update
    set promo_code = excluded.promo_code, commission_pct = excluded.commission_pct,
        status = excluded.status, updated_at = now();
  insert into public.commission_audit_logs(actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'upsert_agent', 'agents', _user_id::text,
          jsonb_build_object('promo_code', upper(trim(_promo_code)), 'commission_pct', _commission_pct, 'status', _status));
end $$;

-- Admin: list agents with performance stats
CREATE OR REPLACE FUNCTION public.admin_list_agents()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Forbidden'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select a.user_id, a.promo_code, a.commission_pct, a.status, a.created_at,
        p.phone, p.full_name,
        (select count(*) from public.referral_attributions r where r.agent_id = a.user_id) as registrations,
        (select count(distinct t.user_id) from public.transactions t
          join public.referral_attributions r on r.user_id = t.user_id
          where r.agent_id = a.user_id and t.type = 'deposit' and t.status = 'successful') as depositing_users,
        (select coalesce(sum(t.amount),0) from public.transactions t
          join public.referral_attributions r on r.user_id = t.user_id
          where r.agent_id = a.user_id and t.type = 'deposit' and t.status = 'successful') as deposit_total,
        (select coalesce(sum(c.amount) filter (where c.status = 'pending'),0) from public.agent_commissions c where c.agent_id = a.user_id) as commission_pending,
        (select coalesce(sum(c.amount) filter (where c.status = 'approved'),0) from public.agent_commissions c where c.agent_id = a.user_id) as commission_approved,
        (select coalesce(sum(c.amount) filter (where c.status = 'paid'),0) from public.agent_commissions c where c.agent_id = a.user_id) as commission_paid,
        (select coalesce(sum(c.amount),0) from public.agent_commissions c where c.agent_id = a.user_id) as commission_total
      from public.agents a join public.profiles p on p.id = a.user_id
    ) x
  ), '[]'::jsonb);
end $$;

-- Admin: revenue report, optionally filtered by agent and date range
CREATE OR REPLACE FUNCTION public.admin_agent_report(_agent_id uuid DEFAULT NULL, _from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
declare f timestamptz := coalesce(_from, '-infinity'::timestamptz);
        t timestamptz := coalesce(_to, 'infinity'::timestamptz);
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Forbidden'; end if;
  return jsonb_build_object(
    'registered_users', (select count(*) from public.referral_attributions r
      where (_agent_id is null or r.agent_id = _agent_id) and r.created_at between f and t),
    'depositing_users', (select count(distinct x.user_id) from public.transactions x
      join public.referral_attributions r on r.user_id = x.user_id
      where (_agent_id is null or r.agent_id = _agent_id)
        and x.type = 'deposit' and x.status = 'successful' and x.updated_at between f and t),
    'confirmed_deposits', (select count(*) from public.transactions x
      join public.referral_attributions r on r.user_id = x.user_id
      where (_agent_id is null or r.agent_id = _agent_id)
        and x.type = 'deposit' and x.status = 'successful' and x.updated_at between f and t),
    'deposit_amount', (select coalesce(sum(x.amount),0) from public.transactions x
      join public.referral_attributions r on r.user_id = x.user_id
      where (_agent_id is null or r.agent_id = _agent_id)
        and x.type = 'deposit' and x.status = 'successful' and x.updated_at between f and t),
    'commission_total', (select coalesce(sum(c.amount),0) from public.agent_commissions c
      where (_agent_id is null or c.agent_id = _agent_id) and c.created_at between f and t),
    'commission_pending', (select coalesce(sum(c.amount),0) from public.agent_commissions c
      where (_agent_id is null or c.agent_id = _agent_id) and c.status = 'pending' and c.created_at between f and t),
    'commission_approved', (select coalesce(sum(c.amount),0) from public.agent_commissions c
      where (_agent_id is null or c.agent_id = _agent_id) and c.status = 'approved' and c.created_at between f and t),
    'commission_paid', (select coalesce(sum(c.amount),0) from public.agent_commissions c
      where (_agent_id is null or c.agent_id = _agent_id) and c.status = 'paid' and c.created_at between f and t)
  );
end $$;

-- Admin: approve / reject / mark paid a commission
CREATE OR REPLACE FUNCTION public.admin_set_commission_status(_id uuid, _status text, _note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare old public.agent_commissions;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Forbidden'; end if;
  if _status not in ('pending','approved','paid','rejected') then raise exception 'Status batili'; end if;
  select * into old from public.agent_commissions where id = _id for update;
  if old.id is null then raise exception 'Commission haipo'; end if;
  update public.agent_commissions
    set status = _status, note = coalesce(_note, note), reviewed_by = auth.uid(), reviewed_at = now()
    where id = _id;
  insert into public.commission_audit_logs(actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'commission_' || _status, 'agent_commissions', _id::text,
          jsonb_build_object('from', old.status, 'to', _status, 'amount', old.amount, 'note', _note));
end $$;

-- Agent: own dashboard (active agents only, own data only)
CREATE OR REPLACE FUNCTION public.my_agent_dashboard()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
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
    'deposit_total', (select coalesce(sum(t.amount),0) from public.transactions t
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
      select r.user_id, p.phone, r.created_at,
        (select coalesce(sum(t.amount),0) from public.transactions t
          where t.user_id = r.user_id and t.type = 'deposit' and t.status = 'successful') as deposit_total,
        (select count(*) from public.transactions t
          where t.user_id = r.user_id and t.type = 'deposit' and t.status = 'successful') as deposit_count
      from public.referral_attributions r join public.profiles p on p.id = r.user_id
      where r.agent_id = ag.user_id limit 200) r2), '[]'::jsonb),
    'commissions', coalesce((select jsonb_agg(row_to_json(c2)::jsonb order by c2.created_at desc) from (
      select c.id, c.deposit_amount, c.commission_pct, c.amount, c.status, c.created_at, p.phone
      from public.agent_commissions c join public.profiles p on p.id = c.user_id
      where c.agent_id = ag.user_id limit 200) c2), '[]'::jsonb)
  );
end $$;