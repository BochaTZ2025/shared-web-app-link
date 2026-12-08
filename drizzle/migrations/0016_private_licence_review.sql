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