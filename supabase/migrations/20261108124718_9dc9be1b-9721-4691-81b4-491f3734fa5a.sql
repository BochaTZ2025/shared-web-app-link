REVOKE EXECUTE ON FUNCTION public.trg_auto_markets() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.reject_stale_provider_leg() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trg_auto_markets() TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_stale_provider_leg() TO service_role;
REVOKE EXECUTE ON FUNCTION public.provider_market_override() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provider_market_override() TO service_role;