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
 ELSE
  UPDATE public.markets SET provider_manual_override=true WHERE id=NEW.market_id AND provider_key IS NOT NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER provider_market_override BEFORE UPDATE ON public.markets FOR EACH ROW EXECUTE FUNCTION public.provider_market_override();
CREATE TRIGGER provider_price_override AFTER UPDATE OF price ON public.odds FOR EACH ROW EXECUTE FUNCTION public.provider_market_override();
CREATE OR REPLACE FUNCTION public.import_apifootball(_fixtures jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f jsonb; k jsonb; o jsonb; sid uuid; lid uuid; hid uuid; aid uuid; mid uuid; kid uuid; oldstatus text; price numeric; n integer:=0; markets_n integer:=0;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service only'; END IF;
 IF jsonb_typeof(_fixtures)<>'array' OR jsonb_array_length(_fixtures)>500 THEN RAISE EXCEPTION 'Invalid fixtures'; END IF;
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
  IF mid IS NULL THEN
   INSERT INTO public.matches(league_id,home_team_id,away_team_id,kickoff_at,status,published,apifootball_id) VALUES(lid,hid,aid,(f->>'kickoff')::timestamptz,(f->>'status')::public.match_status,true,f->>'id') RETURNING id INTO mid;
  END IF;
  UPDATE public.matches SET kickoff_at=(f->>'kickoff')::timestamptz,status=(f->>'status')::public.match_status,home_score=(f->>'home_score')::integer,away_score=(f->>'away_score')::integer,minute=(f->>'minute')::integer,provider_status=f->>'provider_status',last_synced_at=now(),review_flag=CASE WHEN f->>'status' IN ('finished','cancelled') THEN 'provider_result_requires_admin_settlement' ELSE NULL END WHERE id=mid;
  IF f->>'status'<>'upcoming' OR (f->>'kickoff')::timestamptz<=now() THEN
   UPDATE public.markets SET status='suspended' WHERE match_id=mid AND provider_key LIKE 'prematch:%' AND status='open' AND NOT provider_manual_override;
  END IF;
  IF f->>'status'<>'live' THEN UPDATE public.markets SET status='suspended' WHERE match_id=mid AND provider_key LIKE 'live:%' AND status='open' AND NOT provider_manual_override; END IF;
  IF f->>'status' IN ('upcoming','live') THEN
   FOR k IN SELECT value FROM jsonb_array_elements(coalesce(f->'markets','[]')) LOOP
    INSERT INTO public.markets(match_id,name,status,sort,provider_key) VALUES(mid,k->>'name','suspended',CASE WHEN k->>'name'='1X2' THEN 0 ELSE 10 END,k->>'key') ON CONFLICT(match_id,provider_key) DO NOTHING;
    SELECT id,status INTO kid,oldstatus FROM public.markets WHERE match_id=mid AND provider_key=k->>'key' AND NOT provider_manual_override;
    IF kid IS NULL OR oldstatus='settled' THEN CONTINUE; END IF;
    FOR o IN SELECT value FROM jsonb_array_elements(k->'options') LOOP
     price:=round((o->>'price')::numeric,2);
     IF price NOT BETWEEN 1.01 AND 999999.99 OR nullif(o->>'label','') IS NULL THEN RAISE EXCEPTION 'Invalid odds'; END IF;
     IF EXISTS(SELECT 1 FROM public.odds WHERE market_id=kid AND label=o->>'label') THEN UPDATE public.odds SET price=price,updated_at=now() WHERE market_id=kid AND label=o->>'label';
     ELSE INSERT INTO public.odds(market_id,label,price,sort) VALUES(kid,o->>'label',price,CASE o->>'label' WHEN '1' THEN 1 WHEN 'X' THEN 2 WHEN '2' THEN 3 ELSE 10 END); END IF;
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