-- Atomic automatic publication for validated admin fixture batches. Existing stored fixtures remain untouched.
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
    IF mid IS NOT NULL THEN
      -- Do not overwrite provider/manual prices or republish deliberately hidden fixtures.
      skipped := skipped + 1;
      CONTINUE;
    END IF;
    INSERT INTO public.matches(league_id,home_team_id,away_team_id,kickoff_at,status,published) VALUES(_league_id,hid,aid,ko,'upcoming',true) RETURNING id INTO mid;
    INSERT INTO public.markets(match_id,name,sort) VALUES(mid,CASE WHEN slug IN ('basketball','tennis') THEN 'Winner' ELSE '1X2' END,1) RETURNING id INTO kid;
    INSERT INTO public.odds(market_id,label,price,sort) VALUES(kid,'1',p1,1),(kid,'2',p2,3);
    IF slug NOT IN ('basketball','tennis') THEN INSERT INTO public.odds(market_id,label,price,sort) VALUES(kid,'X',px,2); END IF;
    created := created + 1;
    ids := ids || to_jsonb(mid);
  END LOOP;
  PERFORM set_config('sportwin.manual_fixture_batch', 'off', true);
  PERFORM public.log_audit('create_fixture_batch','matches',_league_id::text,jsonb_build_object('count',n,'ids',ids));
  IF EXISTS (SELECT 1 FROM public.matches m WHERE ids @> to_jsonb(m.id) AND NOT m.published) THEN
    RAISE EXCEPTION 'Uchapishaji haujathibitishwa; hakuna mechi iliyohifadhiwa.';
  END IF;
  RETURN jsonb_build_object('count',created,'skipped',skipped,'published',created,'ids',ids);
END $$;
REVOKE ALL ON FUNCTION public.admin_create_fixtures(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_fixtures(uuid,jsonb) TO authenticated;
COMMENT ON FUNCTION public.admin_create_fixtures(uuid,jsonb) IS 'Admin-only atomic supplied-price fixture entry with automatic publication; repeat fixtures skipped without changing existing prices or visibility.';