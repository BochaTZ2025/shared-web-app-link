REVOKE ALL ON FUNCTION public.admin_set_agent_demo(uuid,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_agent_demo(uuid,boolean) TO service_role;