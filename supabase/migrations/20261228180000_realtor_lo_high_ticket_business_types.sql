-- High-ticket business types for realtor_lo_success onboarding.
-- Additive and idempotent. Apply after review.
-- Does not rewrite 20261228160000_realtor_lo_success.sql, which is already in production.
-- Existing realtor and loan_officer values stay valid. RLS policies stay intact.

alter table public.realtor_lo_success
  add column if not exists business_type_other text not null default '';

alter table public.realtor_lo_success
  drop constraint if exists realtor_lo_success_role_check;

alter table public.realtor_lo_success
  add constraint realtor_lo_success_role_check check (
    role in (
      '',
      'realtor',
      'loan_officer',
      'hvac',
      'roofing',
      'solar',
      'remodeling',
      'plumbing_electrical',
      'med_spa',
      'dental',
      'legal',
      'insurance',
      'coaching_consulting',
      'agency',
      'other'
    )
  );

create or replace function public.realtor_lo_complete_onboarding(p_business uuid)
returns public.realtor_lo_success
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.realtor_lo_success;
  v_ig text;
begin
  if p_business is null or not public.acq_can_edit(p_business) then
    raise exception 'not allowed';
  end if;
  select * into v_row from public.realtor_lo_success where business_id = p_business;
  if v_row.business_id is null then
    raise exception 'onboarding record missing';
  end if;
  select status into v_ig from public.ig_connections where business_id = p_business;
  if btrim(v_row.full_name) = ''
     or v_row.role not in (
       'realtor',
       'loan_officer',
       'hvac',
       'roofing',
       'solar',
       'remodeling',
       'plumbing_electrical',
       'med_spa',
       'dental',
       'legal',
       'insurance',
       'coaching_consulting',
       'agency',
       'other'
     )
     or (v_row.role = 'other' and btrim(coalesce(v_row.business_type_other, '')) = '')
     or btrim(v_row.brokerage_or_lender) = ''
     or btrim(v_row.target_county) = ''
     or btrim(v_row.target_city) = ''
     or v_row.booking_link !~* '^https://'
     or coalesce(v_ig, '') <> 'connected'
     or (v_row.role = 'loan_officer' and v_row.nmls_number !~ '^[0-9]{4,12}$') then
    raise exception 'onboarding incomplete';
  end if;
  update public.realtor_lo_success
     set onboarding_completed_at = coalesce(onboarding_completed_at, now())
   where business_id = p_business
   returning * into v_row;
  update public.acq_onboarding
     set booking_link = v_row.booking_link,
         updated_at = now(),
         updated_by = auth.uid()
   where business_id = p_business;
  if not found then
    insert into public.acq_onboarding (business_id, booking_link, updated_by)
    values (p_business, v_row.booking_link, auth.uid());
  end if;
  update public.acq_settings
     set booking_fallback_url = v_row.booking_link,
         updated_at = now()
   where agent_id = p_business;
  return v_row;
end;
$$;

revoke all on function public.realtor_lo_complete_onboarding(uuid) from public, anon;
grant execute on function public.realtor_lo_complete_onboarding(uuid) to authenticated, service_role;
