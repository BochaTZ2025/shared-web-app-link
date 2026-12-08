CREATE OR REPLACE FUNCTION public.admin_add_match_market(_match_id uuid, _name text, _options jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE kid uuid; row jsonb; label text; price numeric; n int := 0; labels text[] := '{}';
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Ni msimamizi pekee anayeruhusiwa.'; END IF;
  PERFORM 1 FROM public.matches WHERE id=_match_id AND status IN ('upcoming','live','suspended') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Mechi haipo au imekwisha.'; END IF;
  IF nullif(btrim(_name),'') IS NULL THEN RAISE EXCEPTION 'Weka jina la soko.'; END IF;
  IF jsonb_typeof(_options) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Weka machaguo na odds.'; END IF;
  IF jsonb_array_length(_options)<1 OR jsonb_array_length(_options)>200 THEN RAISE EXCEPTION 'Weka machaguo 1 hadi 200.'; END IF;
  IF EXISTS(SELECT 1 FROM public.markets WHERE match_id=_match_id AND lower(name)=lower(btrim(_name))) THEN RAISE EXCEPTION 'Soko tayari lipo; badilisha odds zake badala ya kulirudia.'; END IF;
  PERFORM set_config('sportwin.manual_fixture_batch','on',true);
  INSERT INTO public.markets(match_id,name,sort) VALUES(_match_id,btrim(_name),10) RETURNING id INTO kid;
  FOR row IN SELECT value FROM jsonb_array_elements(_options) LOOP
    label := btrim(row->>'label'); price := (row->>'price')::numeric; n := n+1;
    IF label IS NULL OR length(label)=0 OR lower(label)=ANY(labels) OR price IS NULL OR price NOT BETWEEN 1.01 AND 999999.99 OR price<>round(price,2) THEN RAISE EXCEPTION 'Chaguo %: jina au odds si sahihi.',n; END IF;
    labels := array_append(labels,lower(label));
    INSERT INTO public.odds(market_id,label,price,sort) VALUES(kid,label,price,n);
  END LOOP;
  PERFORM set_config('sportwin.manual_fixture_batch','off',true);
  PERFORM public.log_audit('create_manual_market','markets',kid::text,jsonb_build_object('match_id',_match_id,'name',_name,'selections',n));
  RETURN kid;
END $$;
REVOKE ALL ON FUNCTION public.admin_add_match_market(uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_add_match_market(uuid,text,jsonb) TO authenticated;