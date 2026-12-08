CREATE TABLE public.admin_revenue_baseline (
 id integer PRIMARY KEY DEFAULT 1 CHECK(id=1),
 baseline_stakes numeric NOT NULL DEFAULT 0,
 baseline_payouts numeric NOT NULL DEFAULT 0,
 started_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_revenue_baseline TO authenticated;
GRANT ALL ON public.admin_revenue_baseline TO service_role;
ALTER TABLE public.admin_revenue_baseline ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin revenue baseline read" ON public.admin_revenue_baseline FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
INSERT INTO public.admin_revenue_baseline(id,baseline_stakes,baseline_payouts) SELECT 1,coalesce(sum(stake),0),coalesce(sum(payout),0) FROM public.bets;
CREATE OR REPLACE FUNCTION public.admin_revenue_report() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.admin_revenue_baseline; stakes numeric; payouts numeric;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
 SELECT * INTO b FROM public.admin_revenue_baseline WHERE id=1;
 SELECT coalesce(sum(stake),0),coalesce(sum(payout),0) INTO stakes,payouts FROM public.bets;
 RETURN jsonb_build_object('revenue',(stakes-b.baseline_stakes)-(payouts-b.baseline_payouts),'started_at',b.started_at);
END $$;
REVOKE ALL ON FUNCTION public.admin_revenue_report() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_revenue_report() TO authenticated,service_role;