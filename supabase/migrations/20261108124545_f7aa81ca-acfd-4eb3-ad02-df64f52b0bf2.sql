CREATE TABLE public.licence_evidence(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),uploaded_by uuid NOT NULL,path text NOT NULL UNIQUE,licence_number text NOT NULL,qr_number text NOT NULL DEFAULT '',source_reference text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','reviewed','rejected')),review_note text NOT NULL DEFAULT '',reviewed_by uuid,reviewed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.licence_evidence TO authenticated;
GRANT ALL ON public.licence_evidence TO service_role;
ALTER TABLE public.licence_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin evidence read" ON public.licence_evidence FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admin evidence previews" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='licence-evidence' AND public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.review_licence_evidence(_id uuid,_status text,_note text,_source text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
 IF _status NOT IN('reviewed','rejected') OR length(trim(coalesce(_note,'')))<10 OR length(_note)>2000 OR length(_source)>1000 OR (_status='reviewed' AND length(trim(coalesce(_source,'')))<10) THEN RAISE EXCEPTION 'Weka maelezo ya ukaguzi na kumbukumbu rasmi ya Bodi'; END IF;
 UPDATE public.licence_evidence SET status=_status,review_note=trim(_note),source_reference=trim(_source),reviewed_by=auth.uid(),reviewed_at=now() WHERE id=_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Uthibitisho haupo'; END IF;
 PERFORM public.log_audit('licence_evidence_review','licence_evidence',_id::text,jsonb_build_object('status',_status,'note',_note,'source',_source));
END $$;
REVOKE ALL ON FUNCTION public.review_licence_evidence(uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_licence_evidence(uuid,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_auto_markets() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE mid uuid;
BEGIN
  IF current_setting('sportwin.manual_fixture_batch', true) = 'on' OR pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  SELECT k.match_id INTO mid FROM public.markets k WHERE k.id = new.market_id AND k.name = '1X2';
  IF mid IS NOT NULL AND (SELECT count(*) FROM public.odds WHERE market_id = new.market_id) >= 3 THEN PERFORM public.auto_markets(mid); END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION public.admin_create_fixtures(_league_id uuid, _fixtures jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sport uuid; slug text; row jsonb; h text; a text; hid uuid; aid uuid; mid uuid; kid uuid; ko timestamptz; p1 numeric; px numeric; p2 numeric; n int := 0; created int := 0; skipped int := 0; ids jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Ni msimamizi pekee anayeruhusiwa kuongeza mechi.'; END IF;
  IF jsonb_typeof(_fixtures) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Orodha ya mechi si sahihi.'; END IF;
  IF jsonb_array_length(_fixtures) < 1 OR jsonb_array_length(_fixtures) > 100 THEN RAISE EXCEPTION 'Weka mechi 1 hadi 100 kwa pamoja.'; END IF;
  SELECT l.sport_id, s.slug INTO sport, slug FROM public.leagues l JOIN public.sports s ON s.id=l.sport_id WHERE l.id=_league_id;
  IF sport IS NULL THEN RAISE EXCEPTION 'Chagua ligi sahihi.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_league_id::text, 0));
  PERFORM set_config('sportwin.manual_fixture_batch', 'on', true);
  FOR row IN SELECT value FROM jsonb_array_elements(_fixtures) LOOP
    n := n + 1;
    h := regexp_replace(btrim(row->>'home'), '\s+', ' ', 'g'); a := regexp_replace(btrim(row->>'away'), '\s+', ' ', 'g');
    IF h IS NULL OR a IS NULL OR length(h)=0 OR length(a)=0 OR length(h)>150 OR length(a)>150 OR lower(h)=lower(a) THEN RAISE EXCEPTION 'Mechi %: majina ya timu mbili tofauti yanahitajika.', n; END IF;
    BEGIN
      ko := (row->>'kickoff')::timestamptz; p1 := (row->>'p1')::numeric; p2 := (row->>'p2')::numeric;
      IF slug NOT IN ('basketball','tennis') THEN px := (row->>'px')::numeric; END IF;
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Mechi %: tarehe au odds si sahihi.', n; END;
    IF ko IS NULL OR ko <= now() THEN RAISE EXCEPTION 'Mechi %: muda wa kuanza lazima uwe ujao.', n; END IF;
    IF p1 IS NULL OR p2 IS NULL OR p1 NOT BETWEEN 1.01 AND 999999.99 OR p2 NOT BETWEEN 1.01 AND 999999.99 OR p1 <> round(p1,2) OR p2 <> round(p2,2) OR (slug NOT IN ('basketball','tennis') AND (px IS NULL OR px NOT BETWEEN 1.01 AND 999999.99 OR px <> round(px,2))) THEN RAISE EXCEPTION 'Mechi %: odds ziwe 1.01 hadi 999999.99, desimali zisizozidi mbili.', n; END IF;
    SELECT id INTO hid FROM public.teams WHERE sport_id=sport AND lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))=lower(h) ORDER BY id LIMIT 1;
    IF hid IS NULL THEN INSERT INTO public.teams(sport_id,name) VALUES(sport,h) RETURNING id INTO hid; END IF;
    SELECT id INTO aid FROM public.teams WHERE sport_id=sport AND lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))=lower(a) ORDER BY id LIMIT 1;
    IF aid IS NULL THEN INSERT INTO public.teams(sport_id,name) VALUES(sport,a) RETURNING id INTO aid; END IF;
    SELECT id INTO mid FROM public.matches WHERE league_id=_league_id AND home_team_id=hid AND away_team_id=aid AND kickoff_at=ko ORDER BY id LIMIT 1;
    IF mid IS NOT NULL THEN skipped := skipped + 1; CONTINUE; END IF;
    INSERT INTO public.matches(league_id,home_team_id,away_team_id,kickoff_at,status,published) VALUES(_league_id,hid,aid,ko,'upcoming',true) RETURNING id INTO mid;
    INSERT INTO public.markets(match_id,name,sort) VALUES(mid,CASE WHEN slug IN ('basketball','tennis') THEN 'Winner' ELSE '1X2' END,1) RETURNING id INTO kid;
    INSERT INTO public.odds(market_id,label,price,sort) VALUES(kid,'1',p1,1),(kid,'2',p2,3);
    IF slug NOT IN ('basketball','tennis') THEN INSERT INTO public.odds(market_id,label,price,sort) VALUES(kid,'X',px,2); END IF;
    created := created + 1; ids := ids || to_jsonb(mid);
  END LOOP;
  PERFORM set_config('sportwin.manual_fixture_batch', 'off', true);
  PERFORM public.log_audit('create_fixture_batch','matches',_league_id::text,jsonb_build_object('count',n,'ids',ids));
  IF EXISTS (SELECT 1 FROM public.matches m WHERE ids @> to_jsonb(m.id) AND NOT m.published) THEN RAISE EXCEPTION 'Uchapishaji haujathibitishwa; hakuna mechi iliyohifadhiwa.'; END IF;
  RETURN jsonb_build_object('count',created,'skipped',skipped,'published',created,'ids',ids);
END $$;
REVOKE ALL ON FUNCTION public.admin_create_fixtures(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_fixtures(uuid,jsonb) TO authenticated;
COMMENT ON FUNCTION public.admin_create_fixtures(uuid,jsonb) IS 'Admin-only atomic supplied-price fixture entry with automatic publication; repeat fixtures skipped without changing existing prices or visibility.';

ALTER TABLE public.matches ADD COLUMN apifootball_id text;
ALTER TABLE public.leagues ADD COLUMN apifootball_id text;
ALTER TABLE public.teams ADD COLUMN apifootball_id text;
ALTER TABLE public.markets ADD COLUMN provider_key text;
ALTER TABLE public.markets ADD COLUMN provider_manual_override boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX matches_apifootball_id_key ON public.matches(apifootball_id);
CREATE UNIQUE INDEX leagues_apifootball_id_key ON public.leagues(apifootball_id);
CREATE UNIQUE INDEX teams_apifootball_id_key ON public.teams(apifootball_id);
CREATE UNIQUE INDEX markets_provider_key_key ON public.markets(match_id,provider_key);
CREATE OR REPLACE FUNCTION public.provider_market_override() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_setting('sportwin.provider_import',true)='on' THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='markets' THEN
  IF OLD.provider_key IS NOT NULL AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.name IS DISTINCT FROM OLD.name) THEN NEW.provider_manual_override:=true; END IF;
 ELSE UPDATE public.markets SET provider_manual_override=true WHERE id=NEW.market_id AND provider_key IS NOT NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER provider_market_override BEFORE UPDATE ON public.markets FOR EACH ROW EXECUTE FUNCTION public.provider_market_override();
CREATE TRIGGER provider_price_override AFTER UPDATE OF price ON public.odds FOR EACH ROW EXECUTE FUNCTION public.provider_market_override();
CREATE OR REPLACE FUNCTION public.import_apifootball(_fixtures jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f jsonb; k jsonb; o jsonb; sid uuid; lid uuid; hid uuid; aid uuid; mid uuid; kid uuid; oldstatus text; import_price numeric; n integer:=0; markets_n integer:=0;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service only'; END IF;
 IF jsonb_typeof(_fixtures) IS DISTINCT FROM 'array' OR jsonb_array_length(_fixtures)>500 THEN RAISE EXCEPTION 'Invalid fixtures'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('apifootball-import',0));
 PERFORM set_config('sportwin.provider_import','on',true);
 PERFORM set_config('sportwin.manual_fixture_batch','on',true);
 SELECT id INTO sid FROM public.sports WHERE slug='football';
 IF sid IS NULL THEN RAISE EXCEPTION 'Football missing'; END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(_fixtures) LOOP
  INSERT INTO public.leagues(sport_id,name,country,apifootball_id) VALUES(sid,f->>'league_name',f->>'country_name',f->>'league_id') ON CONFLICT(apifootball_id) DO UPDATE SET name=excluded.name,country=excluded.country RETURNING id INTO lid;
  INSERT INTO public.teams(sport_id,name,apifootball_id) VALUES(sid,f->>'home_name',f->>'home_id') ON CONFLICT(apifootball_id) DO UPDATE SET name=excluded.name RETURNING id INTO hid;
  INSERT INTO public.teams(sport_id,name,apifootball_id) VALUES(sid,f->>'away_name',f->>'away_id') ON CONFLICT(apifootball_id) DO UPDATE SET name=excluded.name RETURNING id INTO aid;
  SELECT id INTO mid FROM public.matches WHERE apifootball_id=f->>'id';
  IF mid IS NULL THEN INSERT INTO public.matches(league_id,home_team_id,away_team_id,kickoff_at,status,published,apifootball_id) VALUES(lid,hid,aid,(f->>'kickoff')::timestamptz,(f->>'status')::public.match_status,true,f->>'id') RETURNING id INTO mid; END IF;
  UPDATE public.matches SET kickoff_at=(f->>'kickoff')::timestamptz,status=(f->>'status')::public.match_status,home_score=(f->>'home_score')::integer,away_score=(f->>'away_score')::integer,minute=(f->>'minute')::integer,provider_status=f->>'provider_status',last_synced_at=now(),review_flag=CASE WHEN f->>'status' IN ('finished','cancelled') THEN 'provider_result_requires_admin_settlement' ELSE NULL END WHERE id=mid;
  IF f->>'status'<>'upcoming' OR (f->>'kickoff')::timestamptz<=now() THEN UPDATE public.markets SET status='suspended' WHERE match_id=mid AND provider_key LIKE 'prematch:%' AND status='open' AND NOT provider_manual_override; END IF;
  IF f->>'status'<>'live' THEN UPDATE public.markets SET status='suspended' WHERE match_id=mid AND provider_key LIKE 'live:%' AND status='open' AND NOT provider_manual_override; END IF;
  UPDATE public.markets SET status='suspended' WHERE match_id=mid AND provider_key IS NOT NULL AND status='open' AND NOT provider_manual_override AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(f->'markets','[]')) incoming WHERE incoming->>'key'=markets.provider_key);
  IF f->>'status' IN ('upcoming','live') THEN
   FOR k IN SELECT value FROM jsonb_array_elements(coalesce(f->'markets','[]')) LOOP
    INSERT INTO public.markets(match_id,name,status,sort,provider_key) VALUES(mid,k->>'name','suspended',CASE WHEN k->>'name'='1X2' THEN 0 ELSE 10 END,k->>'key') ON CONFLICT(match_id,provider_key) DO NOTHING;
    SELECT id,status INTO kid,oldstatus FROM public.markets WHERE match_id=mid AND provider_key=k->>'key' AND NOT provider_manual_override;
    IF kid IS NULL OR oldstatus='settled' THEN CONTINUE; END IF;
    FOR o IN SELECT value FROM jsonb_array_elements(k->'options') LOOP
     import_price:=round((o->>'price')::numeric,2);
     IF import_price NOT BETWEEN 1.01 AND 999999.99 OR nullif(o->>'label','') IS NULL THEN RAISE EXCEPTION 'Invalid odds'; END IF;
     IF EXISTS(SELECT 1 FROM public.odds WHERE market_id=kid AND label=o->>'label') THEN UPDATE public.odds SET price=import_price,updated_at=now() WHERE market_id=kid AND label=o->>'label';
     ELSE INSERT INTO public.odds(market_id,label,price,sort) VALUES(kid,o->>'label',import_price,CASE o->>'label' WHEN '1' THEN 1 WHEN 'X' THEN 2 WHEN '2' THEN 3 ELSE 10 END); END IF;
    END LOOP;
    UPDATE public.markets SET status=CASE WHEN (k->>'suspended')::boolean OR EXISTS(SELECT 1 FROM public.odds WHERE market_id=kid AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(k->'options') opt WHERE opt->>'label'=odds.label)) THEN 'suspended' ELSE 'open' END,odds_updated_at=now() WHERE id=kid;
    markets_n:=markets_n+1;
   END LOOP;
  END IF;
  n:=n+1;
 END LOOP;
 PERFORM set_config('sportwin.manual_fixture_batch','off',true);
 RETURN jsonb_build_object('fixtures',n,'markets',markets_n);
END $$;
REVOKE ALL ON FUNCTION public.import_apifootball(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.import_apifootball(jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.reject_stale_provider_leg() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.markets k JOIN public.matches m ON m.id=k.match_id WHERE k.id=NEW.market_id AND k.provider_key IS NOT NULL AND (k.status<>'open' OR k.odds_updated_at IS NULL OR (k.provider_key LIKE 'live:%' AND (m.status<>'live' OR k.odds_updated_at<now()-interval '2 minutes')))) THEN RAISE EXCEPTION 'Odds za live zimebadilika au zimesimamishwa; kagua mkeka.'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER reject_stale_provider_leg BEFORE INSERT ON public.bet_legs FOR EACH ROW EXECUTE FUNCTION public.reject_stale_provider_leg();

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'TZ' CHECK (country IN ('TZ','KE','UG','RW'));
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS country_limits jsonb NOT NULL DEFAULT '{"KE":{"enabled":true,"min_stake":10,"max_stake":50000,"min_deposit":50,"max_deposit":250000,"min_withdrawal":100,"max_withdrawal":150000},"UG":{"enabled":true,"min_stake":500,"max_stake":2000000,"min_deposit":1000,"max_deposit":5000000,"min_withdrawal":2000,"max_withdrawal":3000000},"RW":{"enabled":true,"min_stake":100,"max_stake":500000,"min_deposit":500,"max_deposit":2000000,"min_withdrawal":1000,"max_withdrawal":1000000}}'::jsonb;
CREATE OR REPLACE FUNCTION public.country_currency(_c text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE _c WHEN 'KE' THEN 'KES' WHEN 'UG' THEN 'UGX' WHEN 'RW' THEN 'RWF' ELSE 'TZS' END $$;
CREATE OR REPLACE FUNCTION public.user_limits(_uid uuid)
RETURNS TABLE(country text, currency text, min_stake numeric, max_stake numeric, min_deposit numeric, max_deposit numeric, min_withdrawal numeric, max_withdrawal numeric, enabled boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c text; s public.site_settings; l jsonb;
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' AND (auth.uid() IS NULL OR _uid IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
 SELECT coalesce(p.country,'TZ') INTO c FROM public.profiles p WHERE p.id = _uid;
 c := coalesce(c,'TZ'); SELECT * INTO s FROM public.site_settings WHERE id = 1;
 IF c = 'TZ' THEN RETURN QUERY SELECT 'TZ'::text, 'TZS'::text, s.min_stake, s.max_stake, coalesce((s.payment_settings->>'min_deposit')::numeric,1000), coalesce((s.payment_settings->>'max_deposit')::numeric,5000000), coalesce((s.payment_settings->>'min_withdrawal')::numeric,2000), 7000000::numeric, true;
 ELSE l := coalesce(s.country_limits->c,'{}'::jsonb); RETURN QUERY SELECT c, public.country_currency(c), coalesce((l->>'min_stake')::numeric,1), coalesce((l->>'max_stake')::numeric,1000000), coalesce((l->>'min_deposit')::numeric,1), coalesce((l->>'max_deposit')::numeric,1000000), coalesce((l->>'min_withdrawal')::numeric,1), coalesce((l->>'max_withdrawal')::numeric,1000000), coalesce((l->>'enabled')::boolean,true);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.user_limits(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_limits(uuid) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.my_limits()
RETURNS TABLE(country text, currency text, min_stake numeric, max_stake numeric, min_deposit numeric, max_deposit numeric, min_withdrawal numeric, max_withdrawal numeric, enabled boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT * FROM public.user_limits(auth.uid()) $$;
REVOKE ALL ON FUNCTION public.my_limits() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_limits() TO authenticated;