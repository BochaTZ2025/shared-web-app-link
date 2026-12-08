CREATE OR REPLACE FUNCTION public.admin_set_agent_demo(_user_id uuid, _is_demo boolean, _actor_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' OR _actor_id IS NULL OR NOT public.has_role(_actor_id, 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.agents WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'Only agent accounts can be marked as demo';
  END IF;
  UPDATE public.wallets SET is_demo = _is_demo, updated_at = now() WHERE user_id = _user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agent wallet not found'; END IF;
  INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,details)
  VALUES(_actor_id,'agent_demo_' || CASE WHEN _is_demo THEN 'enabled' ELSE 'disabled' END,'wallets',_user_id::text,jsonb_build_object('is_demo',_is_demo));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_agent_demo(uuid,boolean,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_agent_demo(uuid,boolean,uuid) TO service_role;