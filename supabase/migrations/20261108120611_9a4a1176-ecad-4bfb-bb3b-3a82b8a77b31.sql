revoke execute on function public.void_match(uuid,text) from public, anon;
grant execute on function public.void_match(uuid,text) to authenticated, service_role;
alter function public.payout_config() security invoker;