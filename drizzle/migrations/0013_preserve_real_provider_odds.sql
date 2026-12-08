CREATE OR REPLACE FUNCTION public.trg_auto_markets() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE mid uuid; BEGIN
 IF current_setting('sportwin.manual_fixture_batch',true)='on' OR pg_trigger_depth()>1 OR EXISTS(SELECT 1 FROM public.markets WHERE id=NEW.market_id AND provider_key IS NOT NULL) THEN RETURN NULL; END IF;
 SELECT k.match_id INTO mid FROM public.markets k WHERE k.id=NEW.market_id AND k.name='1X2';
 IF mid IS NOT NULL AND (SELECT count(*) FROM public.odds WHERE market_id=NEW.market_id)>=3 THEN PERFORM public.auto_markets(mid); END IF;
 RETURN NULL; END $$;