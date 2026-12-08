alter function public.audit_immutable() set search_path = public;
revoke execute on function public.audit_row_change() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create policy "service rounds access" on public.aviator_rounds for all to service_role using (true) with check (true);
create policy "service receipt token access" on public.winning_receipt_shares for all to service_role using (true) with check (true);