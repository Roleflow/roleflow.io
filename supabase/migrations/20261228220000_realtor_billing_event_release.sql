-- Releases a claimed Realtor Stripe event when provisioning fails, so Stripe
-- can deliver it again. Does not change workspaces, memberships, or prompts.
-- NOT APPLIED to production by this change. Apply after review, after
-- 20261227120000_realtor_lo_module.sql.

create or replace function public.realtor_release_stripe_event(p_event_id text)
returns boolean
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    return false;
  end if;
  if p_event_id is null or btrim(p_event_id) = '' then
    return false;
  end if;
  delete from private.realtor_stripe_events where event_id = p_event_id;
  return found;
end;
$$;

revoke all on function public.realtor_release_stripe_event(text) from public, anon, authenticated;
grant execute on function public.realtor_release_stripe_event(text) to service_role;
