-- realtor_lo 24-hour onboarding, Week-1 activation, and Month-1–3+ success tracking.
-- NOT APPLIED to production by this change. Apply after review.
-- Additive. Does not rewrite core workspaces, pricing pages, or Trial Reels tables.
-- Table names stay distinct from any other Realtor/LO billing module.

create table if not exists public.realtor_lo_success (
  business_id uuid primary key references public.acq_workspaces (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  module text not null default 'realtor_lo',
  full_name text not null default '',
  role text not null default '',
  brokerage_or_lender text not null default '',
  nmls_number text not null default '',
  target_county text not null default '',
  target_city text not null default '',
  preferred_language text not null default 'en',
  booking_link text not null default '',
  past_client_csv_path text not null default '',
  past_client_import_status text not null default 'none',
  past_client_import_count integer not null default 0,
  onboarding_started_at timestamptz,
  onboarding_completed_at timestamptz,
  checkout_at timestamptz,
  t0_sent_at timestamptz,
  t6_nudge_at timestamptz,
  t18_nudge_at timestamptz,
  t24_escalated_at timestamptz,
  pillar_trial_reels_status text not null default 'pending',
  pillar_dm_setter_status text not null default 'pending',
  pillar_geo_page_status text not null default 'pending',
  pillar_crm_status text not null default 'pending',
  geo_page_url text not null default '',
  geo_ai_rank integer,
  stripe_customer_id text,
  stripe_subscription_id text,
  plan_tier text not null default 'starter_397',
  plan_price_cents integer not null default 39700,
  payment_status text not null default 'incomplete',
  dunning_state text not null default 'none',
  payment_failed_at timestamptz,
  upgrade_eligible boolean not null default false,
  upgrade_eligible_at timestamptz,
  upgrade_basis text not null default '',
  upgrade_verified_at timestamptz,
  upgrade_offered_at timestamptz,
  upgrade_accepted_at timestamptz,
  upgrade_price_cents integer,
  cancellation_requested_at timestamptz,
  cancellation_reason text not null default '',
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint realtor_lo_success_module_check check (module = 'realtor_lo'),
  constraint realtor_lo_success_role_check check (role in ('', 'realtor', 'loan_officer')),
  constraint realtor_lo_success_language_check check (preferred_language in ('en', 'es', 'both')),
  constraint realtor_lo_success_import_check check (past_client_import_status in ('none', 'skipped', 'uploaded', 'imported', 'failed')),
  constraint realtor_lo_success_pillar_reels_check check (pillar_trial_reels_status in ('pending', 'in_progress', 'live', 'blocked')),
  constraint realtor_lo_success_pillar_dm_check check (pillar_dm_setter_status in ('pending', 'in_progress', 'live', 'blocked')),
  constraint realtor_lo_success_pillar_geo_check check (pillar_geo_page_status in ('pending', 'in_progress', 'live', 'blocked')),
  constraint realtor_lo_success_pillar_crm_check check (pillar_crm_status in ('pending', 'in_progress', 'live', 'blocked')),
  constraint realtor_lo_success_plan_check check (plan_tier in ('starter_397', 'upgrade_797', 'upgrade_897')),
  constraint realtor_lo_success_payment_check check (payment_status in ('incomplete', 'active', 'past_due', 'paused', 'canceled')),
  constraint realtor_lo_success_dunning_check check (dunning_state in ('none', 'day0', 'day3', 'day5', 'paused')),
  constraint realtor_lo_success_rank_check check (geo_ai_rank is null or geo_ai_rank >= 1),
  constraint realtor_lo_success_import_count_check check (past_client_import_count >= 0)
);

create unique index if not exists realtor_lo_success_subscription_idx
  on public.realtor_lo_success (stripe_subscription_id)
  where stripe_subscription_id is not null and stripe_subscription_id <> '';

create index if not exists realtor_lo_success_customer_idx
  on public.realtor_lo_success (stripe_customer_id)
  where stripe_customer_id is not null and stripe_customer_id <> '';

create index if not exists realtor_lo_success_payment_idx
  on public.realtor_lo_success (payment_status, dunning_state);

create table if not exists public.realtor_lo_momentum (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  period_month date not null,
  reel_views integer not null default 0,
  dm_conversations integer not null default 0,
  booked_calls integer not null default 0,
  geo_page_leads integer not null default 0,
  highlight text not null default '',
  next_focus text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint realtor_lo_momentum_month_check check (period_month = date_trunc('month', period_month)::date),
  constraint realtor_lo_momentum_counts_check check (
    reel_views >= 0 and dm_conversations >= 0 and booked_calls >= 0 and geo_page_leads >= 0
  ),
  constraint realtor_lo_momentum_unique unique (business_id, period_month)
);

create index if not exists realtor_lo_momentum_business_idx
  on public.realtor_lo_momentum (business_id, period_month desc);

create table if not exists public.realtor_lo_past_clients (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  name text not null default '',
  phone text not null default '',
  email text not null default '',
  language text not null default 'en',
  last_transaction text not null default '',
  created_at timestamptz not null default now(),
  constraint realtor_lo_past_clients_language_check check (language in ('en', 'es', 'both')),
  constraint realtor_lo_past_clients_name_check check (char_length(btrim(name)) > 0)
);

create index if not exists realtor_lo_past_clients_business_idx
  on public.realtor_lo_past_clients (business_id, created_at desc);

create table if not exists private.realtor_lo_stripe_events (
  event_id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

revoke all on private.realtor_lo_stripe_events from public, anon, authenticated;

create or replace function public.realtor_lo_note_stripe_event(p_event_id text, p_type text)
returns boolean
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    return false;
  end if;
  insert into private.realtor_lo_stripe_events (event_id, type)
  values (p_event_id, p_type)
  on conflict (event_id) do nothing;
  return found;
end;
$$;

revoke all on function public.realtor_lo_note_stripe_event(text, text) from public, anon, authenticated;
grant execute on function public.realtor_lo_note_stripe_event(text, text) to service_role;

create or replace function public.realtor_lo_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists realtor_lo_success_touch on public.realtor_lo_success;
create trigger realtor_lo_success_touch
  before update on public.realtor_lo_success
  for each row execute function public.realtor_lo_touch_updated_at();

drop trigger if exists realtor_lo_momentum_touch on public.realtor_lo_momentum;
create trigger realtor_lo_momentum_touch
  before update on public.realtor_lo_momentum
  for each row execute function public.realtor_lo_touch_updated_at();

create or replace function public.realtor_lo_guard_success()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.module := 'realtor_lo';
    new.t0_sent_at := null;
    new.t6_nudge_at := null;
    new.t18_nudge_at := null;
    new.t24_escalated_at := null;
    new.pillar_trial_reels_status := 'pending';
    new.pillar_dm_setter_status := 'pending';
    new.pillar_geo_page_status := 'pending';
    new.pillar_crm_status := 'pending';
    new.geo_page_url := '';
    new.geo_ai_rank := null;
    new.stripe_customer_id := null;
    new.stripe_subscription_id := null;
    new.plan_tier := 'starter_397';
    new.plan_price_cents := 39700;
    new.payment_status := coalesce(new.payment_status, 'incomplete');
    new.dunning_state := 'none';
    new.payment_failed_at := null;
    new.upgrade_eligible := false;
    new.upgrade_eligible_at := null;
    new.upgrade_basis := '';
    new.upgrade_verified_at := null;
    new.upgrade_offered_at := null;
    new.upgrade_accepted_at := null;
    new.upgrade_price_cents := null;
    new.cancelled_at := null;
    return new;
  end if;
  new.module := old.module;
  new.user_id := old.user_id;
  new.checkout_at := old.checkout_at;
  new.t0_sent_at := old.t0_sent_at;
  new.t6_nudge_at := old.t6_nudge_at;
  new.t18_nudge_at := old.t18_nudge_at;
  new.t24_escalated_at := old.t24_escalated_at;
  new.pillar_trial_reels_status := old.pillar_trial_reels_status;
  new.pillar_dm_setter_status := old.pillar_dm_setter_status;
  new.pillar_geo_page_status := old.pillar_geo_page_status;
  new.pillar_crm_status := old.pillar_crm_status;
  new.geo_page_url := old.geo_page_url;
  new.geo_ai_rank := old.geo_ai_rank;
  new.stripe_customer_id := old.stripe_customer_id;
  new.stripe_subscription_id := old.stripe_subscription_id;
  new.plan_tier := old.plan_tier;
  new.plan_price_cents := old.plan_price_cents;
  new.payment_status := old.payment_status;
  new.dunning_state := old.dunning_state;
  new.payment_failed_at := old.payment_failed_at;
  new.upgrade_eligible := old.upgrade_eligible;
  new.upgrade_eligible_at := old.upgrade_eligible_at;
  new.upgrade_basis := old.upgrade_basis;
  new.upgrade_verified_at := old.upgrade_verified_at;
  new.upgrade_offered_at := old.upgrade_offered_at;
  new.upgrade_accepted_at := old.upgrade_accepted_at;
  new.upgrade_price_cents := old.upgrade_price_cents;
  new.cancelled_at := old.cancelled_at;
  if old.onboarding_completed_at is not null then
    new.onboarding_completed_at := old.onboarding_completed_at;
  end if;
  return new;
end;
$$;

drop trigger if exists realtor_lo_success_guard on public.realtor_lo_success;
create trigger realtor_lo_success_guard
  before insert or update on public.realtor_lo_success
  for each row execute function public.realtor_lo_guard_success();

create or replace function public.realtor_lo_ensure(p_business uuid)
returns public.realtor_lo_success
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.realtor_lo_success;
  v_owner uuid;
begin
  if p_business is null or not public.acq_can_edit(p_business) then
    raise exception 'not allowed';
  end if;
  select owner_id into v_owner from public.acq_workspaces where id = p_business;
  insert into public.realtor_lo_success (business_id, user_id, onboarding_started_at, checkout_at)
  values (p_business, coalesce(auth.uid(), v_owner), now(), now())
  on conflict (business_id) do nothing;
  perform public.acq_ensure(p_business);
  select * into v_row from public.realtor_lo_success where business_id = p_business;
  return v_row;
end;
$$;

revoke all on function public.realtor_lo_ensure(uuid) from public, anon;
grant execute on function public.realtor_lo_ensure(uuid) to authenticated, service_role;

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
     or v_row.role not in ('realtor', 'loan_officer')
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

create or replace function public.realtor_lo_save_booking(p_business uuid, p_link text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link text := btrim(coalesce(p_link, ''));
begin
  if p_business is null or not public.acq_can_edit(p_business) then
    raise exception 'not allowed';
  end if;
  if v_link <> '' and v_link !~* '^https://' then
    raise exception 'booking link must use https';
  end if;
  insert into public.acq_onboarding (business_id, booking_link, updated_by)
  values (p_business, v_link, auth.uid())
  on conflict (business_id) do update
    set booking_link = excluded.booking_link,
        updated_at = now(),
        updated_by = auth.uid();
  update public.acq_settings
     set booking_fallback_url = v_link,
         updated_at = now()
   where agent_id = p_business;
end;
$$;

revoke all on function public.realtor_lo_save_booking(uuid, text) from public, anon;
grant execute on function public.realtor_lo_save_booking(uuid, text) to authenticated, service_role;

alter table public.realtor_lo_success enable row level security;
alter table public.realtor_lo_momentum enable row level security;
alter table public.realtor_lo_past_clients enable row level security;

drop policy if exists realtor_lo_success_read on public.realtor_lo_success;
create policy realtor_lo_success_read on public.realtor_lo_success
  for select to authenticated using (public.acq_can_read(business_id));
drop policy if exists realtor_lo_success_insert on public.realtor_lo_success;
create policy realtor_lo_success_insert on public.realtor_lo_success
  for insert to authenticated with check (public.acq_can_edit(business_id));
drop policy if exists realtor_lo_success_update on public.realtor_lo_success;
create policy realtor_lo_success_update on public.realtor_lo_success
  for update to authenticated
  using (public.acq_can_edit(business_id))
  with check (public.acq_can_edit(business_id));

drop policy if exists realtor_lo_momentum_read on public.realtor_lo_momentum;
create policy realtor_lo_momentum_read on public.realtor_lo_momentum
  for select to authenticated using (public.acq_can_read(business_id));
drop policy if exists realtor_lo_momentum_write on public.realtor_lo_momentum;
create policy realtor_lo_momentum_write on public.realtor_lo_momentum
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists realtor_lo_past_clients_read on public.realtor_lo_past_clients;
create policy realtor_lo_past_clients_read on public.realtor_lo_past_clients
  for select to authenticated using (public.acq_can_read(business_id));
drop policy if exists realtor_lo_past_clients_write on public.realtor_lo_past_clients;
create policy realtor_lo_past_clients_write on public.realtor_lo_past_clients
  for all to authenticated
  using (public.acq_can_edit(business_id))
  with check (public.acq_can_edit(business_id));

grant select, insert, update on public.realtor_lo_success to authenticated;
grant select on public.realtor_lo_momentum to authenticated;
grant select, insert, update, delete on public.realtor_lo_momentum to authenticated;
grant select, insert, update, delete on public.realtor_lo_past_clients to authenticated;
grant all on public.realtor_lo_success to service_role;
grant all on public.realtor_lo_momentum to service_role;
grant all on public.realtor_lo_past_clients to service_role;
revoke all on public.realtor_lo_success from anon;
revoke all on public.realtor_lo_momentum from anon;
revoke all on public.realtor_lo_past_clients from anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'realtor-lo-imports',
  'realtor-lo-imports',
  false,
  1048576,
  array['text/csv', 'text/plain', 'application/vnd.ms-excel']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists realtor_lo_imports_read on storage.objects;
create policy realtor_lo_imports_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'realtor-lo-imports'
    and public.acq_can_read(public.storage_agent_id(name))
  );
drop policy if exists realtor_lo_imports_insert on storage.objects;
create policy realtor_lo_imports_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'realtor-lo-imports'
    and public.acq_can_edit(public.storage_agent_id(name))
  );
drop policy if exists realtor_lo_imports_update on storage.objects;
create policy realtor_lo_imports_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'realtor-lo-imports'
    and public.acq_can_edit(public.storage_agent_id(name))
  )
  with check (
    bucket_id = 'realtor-lo-imports'
    and public.acq_can_edit(public.storage_agent_id(name))
  );
drop policy if exists realtor_lo_imports_delete on storage.objects;
create policy realtor_lo_imports_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'realtor-lo-imports'
    and public.acq_can_edit(public.storage_agent_id(name))
  );

-- Admins can update operator fields because the guard trigger lets is_admin() through.
drop policy if exists realtor_lo_success_admin_update on public.realtor_lo_success;
create policy realtor_lo_success_admin_update on public.realtor_lo_success
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
