ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS provider_regular_result jsonb;
CREATE OR REPLACE FUNCTION public.settle_apifootball(_fixtures jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f jsonb; m public.matches; k record; o record; b record; h integer; a integer; result text; line numeric; win uuid[]; eligible boolean; winner boolean; count_markets integer:=0; flagged integer:=0;
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Service only'; END IF;
 IF jsonb_typeof(_fixtures) IS DISTINCT FROM 'array' OR jsonb_array_length(_fixtures)>100 THEN RAISE EXCEPTION 'Invalid results'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('apifootball-settlement',0));
 FOR f IN SELECT value FROM jsonb_array_elements(_fixtures) LOOP
  IF f->>'provider_status' NOT IN ('Finished','After ET','After Pen.') OR f->>'status' <> 'finished'
    OR coalesce(f->>'regular_home','') !~ '^\d+$' OR coalesce(f->>'regular_away','') !~ '^\d+$' THEN CONTINUE; END IF;
  h:=(f->>'regular_home')::integer; a:=(f->>'regular_away')::integer;
  SELECT * INTO m FROM public.matches WHERE apifootball_id=f->>'id' FOR UPDATE;
  IF m.id IS NULL OR m.status<>'finished' OR m.provider_status IS DISTINCT FROM f->>'provider_status' OR m.last_synced_at<now()-interval '5 minutes' THEN CONTINUE; END IF;
  IF m.provider_regular_result IS NOT NULL AND m.provider_regular_result IS DISTINCT FROM jsonb_build_object('home',h,'away',a) THEN
   UPDATE public.matches SET review_flag='provider_score_correction_requires_admin' WHERE id=m.id; flagged:=flagged+1; CONTINUE;
  END IF;
  UPDATE public.matches SET provider_regular_result=jsonb_build_object('home',h,'away',a) WHERE id=m.id;
  result:=CASE WHEN h>a THEN '1' WHEN h<a THEN '2' ELSE 'X' END;
  FOR k IN SELECT * FROM public.markets WHERE match_id=m.id AND status<>'settled' AND NOT provider_manual_override ORDER BY id FOR UPDATE LOOP
   eligible:=true; win:='{}'; line:=NULL;
   IF k.provider_key IN ('prematch:1X2','live:Fulltime Result:') THEN NULL;
   ELSIF k.provider_key IN ('prematch:Double Chance','prematch:Both Teams To Score') THEN NULL;
   ELSIF k.provider_key ~ '^prematch:Over/Under [0-9]+\.5$' THEN line:=substring(k.provider_key from '[0-9]+\.5$')::numeric;
   ELSE CONTINUE; END IF;
   FOR o IN SELECT id,label FROM public.odds WHERE market_id=k.id LOOP
    winner:=false;
    IF k.provider_key IN ('prematch:1X2','live:Fulltime Result:') THEN
     IF o.label NOT IN ('1','X','2') THEN eligible:=false; END IF; winner:=o.label=result;
    ELSIF k.provider_key='prematch:Double Chance' THEN
     IF o.label NOT IN ('1X','X2','12') THEN eligible:=false; END IF;
     winner:=(o.label='1X' AND result IN ('1','X')) OR (o.label='X2' AND result IN ('X','2')) OR (o.label='12' AND result IN ('1','2'));
    ELSIF k.provider_key='prematch:Both Teams To Score' THEN
     IF o.label NOT IN ('Yes','No') THEN eligible:=false; END IF; winner:=o.label=CASE WHEN h>0 AND a>0 THEN 'Yes' ELSE 'No' END;
    ELSE
     IF o.label NOT IN ('Over '||line::text,'Under '||line::text) THEN eligible:=false; END IF;
     winner:=(o.label='Over '||line::text AND h+a>line) OR (o.label='Under '||line::text AND h+a<line);
    END IF;
    IF winner THEN win:=array_append(win,o.id); END IF;
   END LOOP;
   IF NOT eligible OR NOT EXISTS(SELECT 1 FROM public.odds WHERE market_id=k.id) THEN CONTINUE; END IF;
   IF cardinality(win)>0 THEN
    PERFORM public.settle_market(k.id,win,false,'APIfootball verified 90-minute result '||h||'-'||a);
   ELSE
    UPDATE public.odds SET result='lost',updated_at=now() WHERE market_id=k.id;
    UPDATE public.markets SET status='settled' WHERE id=k.id;
    UPDATE public.bet_legs SET result='lost' WHERE market_id=k.id;
    FOR b IN SELECT DISTINCT bet_id FROM public.bet_legs WHERE market_id=k.id ORDER BY bet_id LOOP PERFORM public._evaluate_bet(b.bet_id); END LOOP;
    INSERT INTO public.settlements(market_id,winning_odd_ids,is_void,is_correction,bets_affected,note,settled_by)
    VALUES(k.id,win,false,false,(SELECT count(DISTINCT bet_id) FROM public.bet_legs WHERE market_id=k.id),'APIfootball verified 90-minute result; no offered winner',auth.uid());
   END IF;
   count_markets:=count_markets+1;
  END LOOP;
  UPDATE public.matches SET review_flag=CASE WHEN EXISTS(SELECT 1 FROM public.markets WHERE match_id=m.id AND status<>'settled') THEN 'unsupported_markets_require_admin' ELSE NULL END WHERE id=m.id;
 END LOOP;
 RETURN jsonb_build_object('settled',count_markets,'flagged',flagged);
END $$;
REVOKE ALL ON FUNCTION public.settle_apifootball(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_apifootball(jsonb) TO service_role;