DO $$ DECLARE definition text; BEGIN SELECT pg_get_functiondef(oid) INTO definition FROM pg_proc WHERE proname='import_apifootball' AND pronamespace='public'::regnamespace;
definition:=replace(definition,'price numeric;','import_price numeric;');
definition:=replace(definition,'price:=','import_price:=');
definition:=replace(definition,'IF price NOT BETWEEN','IF import_price NOT BETWEEN');
definition:=replace(definition,'SET price=price,','SET price=import_price,');
definition:=replace(definition,$s$VALUES(kid,o->>'label',price,$s$,$s$VALUES(kid,o->>'label',import_price,$s$);
definition:=replace(definition,$s$IF f->>'status' IN ('upcoming','live') THEN$s$, $s$UPDATE public.markets SET status='suspended' WHERE match_id=mid AND provider_key IS NOT NULL AND status='open' AND NOT provider_manual_override AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(f->'markets','[]')) incoming WHERE incoming->>'key'=markets.provider_key); IF f->>'status' IN ('upcoming','live') THEN$s$);
EXECUTE definition; END $$;
CREATE OR REPLACE FUNCTION public.reject_stale_provider_leg() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.markets k JOIN public.matches m ON m.id=k.match_id WHERE k.id=NEW.market_id AND k.provider_key IS NOT NULL AND (k.status<>'open' OR k.odds_updated_at IS NULL OR (k.provider_key LIKE 'live:%' AND (m.status<>'live' OR k.odds_updated_at<now()-interval '2 minutes')))) THEN RAISE EXCEPTION 'Odds za live zimebadilika au zimesimamishwa; kagua mkeka.'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER reject_stale_provider_leg BEFORE INSERT ON public.bet_legs FOR EACH ROW EXECUTE FUNCTION public.reject_stale_provider_leg();