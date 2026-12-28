-- Realtor/LO product module, self-serve billing, and bilingual onboarding.
-- NOT APPLIED to production by this change. Apply after review.
--
-- Existing workspaces keep product_module = 'core' (the default). Roleflow,
-- VAM, Caleb Wat, and Acquisition stay on the current panel. This file does
-- not rewrite those rows, remove tables, or change core billing.

alter table public.acq_workspaces
  add column if not exists product_module text not null default 'core';

alter table public.acq_workspaces
  drop constraint if exists acq_workspaces_product_module_check;

alter table public.acq_workspaces
  add constraint acq_workspaces_product_module_check
  check (product_module in ('core', 'realtor_lo'));

create index if not exists acq_workspaces_product_module_idx
  on public.acq_workspaces (product_module);

create or replace function public.acq_workspace_freeze()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.owner_id is distinct from old.owner_id then
    raise exception 'owner is fixed';
  end if;
  if tg_op = 'UPDATE' and new.join_code is distinct from old.join_code
     and coalesce(auth.role(), '') <> 'service_role' then
    new.join_code := old.join_code;
  end if;
  if tg_op = 'UPDATE' and new.product_module is distinct from old.product_module
     and coalesce(auth.role(), '') <> 'service_role' then
    new.product_module := old.product_module;
  end if;
  return new;
end;
$$;

create table if not exists public.acq_workspace_billing (
  business_id uuid primary key references public.acq_workspaces (id) on delete cascade,
  intro_plan text not null,
  month3_option text not null,
  active_plan text not null,
  billing_month integer not null default 1,
  intro_started_at timestamptz,
  month3_transition_at timestamptz,
  transition_state text not null default 'intro',
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_price_id text,
  last_paid_invoice_id text,
  billing_status text not null default 'incomplete',
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  grace_until timestamptz,
  past_due_at timestamptz,
  canceled_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint acq_workspace_billing_intro_plan_check
    check (intro_plan in ('intro_397', 'intro_497')),
  constraint acq_workspace_billing_month3_check
    check (month3_option in ('flat_797', 'share_10')),
  constraint acq_workspace_billing_active_plan_check
    check (active_plan in ('intro_397', 'intro_497', 'flat_797', 'share_10')),
  constraint acq_workspace_billing_month_check
    check (billing_month >= 1),
  constraint acq_workspace_billing_transition_check
    check (transition_state in ('intro', 'pending_month3', 'month3', 'canceled')),
  constraint acq_workspace_billing_status_check
    check (billing_status in (
      'incomplete', 'active', 'trialing', 'past_due', 'grace',
      'canceled', 'unpaid', 'paused'
    ))
);

create unique index if not exists acq_workspace_billing_subscription_idx
  on public.acq_workspace_billing (stripe_subscription_id)
  where stripe_subscription_id is not null;

create index if not exists acq_workspace_billing_customer_idx
  on public.acq_workspace_billing (stripe_customer_id)
  where stripe_customer_id is not null;

alter table public.acq_workspace_billing enable row level security;
revoke all on table public.acq_workspace_billing from public, anon;
grant select on table public.acq_workspace_billing to authenticated;

drop policy if exists acq_workspace_billing_select on public.acq_workspace_billing;
create policy acq_workspace_billing_select on public.acq_workspace_billing
  for select to authenticated using (public.acq_can_read(business_id));

create table if not exists public.acq_realtor_onboarding (
  business_id uuid primary key references public.acq_workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  language text not null default 'en',
  role text not null default 'realtor',
  full_name text not null default '',
  company text not null default '',
  license_id text not null default '',
  market text not null default '',
  phone text not null default '',
  instagram text not null default '',
  website text not null default '',
  ideal_client text not null default '',
  offer text not null default '',
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint acq_realtor_onboarding_language_check check (language in ('en', 'es')),
  constraint acq_realtor_onboarding_role_check check (role in ('realtor', 'loan_officer', 'both'))
);

alter table public.acq_realtor_onboarding enable row level security;
revoke all on table public.acq_realtor_onboarding from public, anon;
grant select on table public.acq_realtor_onboarding to authenticated;

drop policy if exists acq_realtor_onboarding_select on public.acq_realtor_onboarding;
create policy acq_realtor_onboarding_select on public.acq_realtor_onboarding
  for select to authenticated using (public.acq_can_read(business_id));

create table if not exists public.acq_realtor_sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  amount_cents integer not null,
  currency text not null default 'USD',
  closed_on date not null default (timezone('utc', now()))::date,
  notes text not null default '',
  reported_at timestamptz,
  created_at timestamptz not null default now(),
  constraint acq_realtor_sales_amount_check check (amount_cents >= 0)
);

create index if not exists acq_realtor_sales_business_idx
  on public.acq_realtor_sales (business_id, closed_on);

alter table public.acq_realtor_sales enable row level security;
revoke all on table public.acq_realtor_sales from public, anon;
grant select on table public.acq_realtor_sales to authenticated;

drop policy if exists acq_realtor_sales_select on public.acq_realtor_sales;
create policy acq_realtor_sales_select on public.acq_realtor_sales
  for select to authenticated using (public.acq_can_read(business_id));

create table if not exists private.realtor_stripe_events (
  event_id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

revoke all on private.realtor_stripe_events from public, anon, authenticated;

create or replace function public.realtor_note_stripe_event(p_event_id text, p_type text)
returns boolean
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    return false;
  end if;
  insert into private.realtor_stripe_events (event_id, type)
  values (p_event_id, p_type)
  on conflict (event_id) do nothing;
  return found;
end;
$$;

revoke all on function public.realtor_note_stripe_event(text, text) from public, anon, authenticated;
grant execute on function public.realtor_note_stripe_event(text, text) to service_role;

create or replace function public.realtor_is_self_serve(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from auth.users as u
    where u.id = p_user
      and coalesce(u.raw_user_meta_data->>'signup_product', '') = 'realtor_lo'
  );
$$;

revoke all on function public.realtor_is_self_serve(uuid) from public, anon, authenticated;
grant execute on function public.realtor_is_self_serve(uuid) to service_role;

create or replace function public.realtor_provision_workspace(
  p_user uuid,
  p_name text,
  p_intro_plan text,
  p_month3_option text,
  p_customer_id text,
  p_subscription_id text,
  p_price_id text,
  p_status text,
  p_period_end timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_name text := left(btrim(coalesce(nullif(p_name, ''), 'Realtor')), 80);
  v_code text;
  v_status text := coalesce(nullif(p_status, ''), 'active');
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'not allowed';
  end if;
  if p_user is null then
    raise exception 'user required';
  end if;
  if p_intro_plan not in ('intro_397', 'intro_497') then
    raise exception 'intro plan required';
  end if;
  if p_month3_option not in ('flat_797', 'share_10') then
    raise exception 'month 3 option required';
  end if;
  if v_status not in ('incomplete', 'active', 'trialing', 'past_due', 'grace', 'canceled', 'unpaid', 'paused') then
    v_status := 'active';
  end if;

  select id into v_id
  from public.acq_workspaces
  where owner_id = p_user
    and product_module = 'realtor_lo'
  order by created_at
  limit 1;

  if v_id is null then
    v_code := lower(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
    insert into public.acq_workspaces (owner_id, name, join_code, product_module)
    values (p_user, v_name, v_code, 'realtor_lo')
    returning id into v_id;
  end if;

  insert into public.acq_members (business_id, user_id, role, status)
  values (v_id, p_user, 'owner', 'active')
  on conflict (business_id, user_id) do nothing;

  perform public.acq_ensure(v_id);

  insert into public.acq_workspace_billing (
    business_id, intro_plan, month3_option, active_plan, billing_month,
    intro_started_at, transition_state, stripe_customer_id, stripe_subscription_id,
    stripe_price_id, billing_status, current_period_end, updated_at
  ) values (
    v_id, p_intro_plan, p_month3_option, p_intro_plan, 1,
    now(), 'intro', nullif(p_customer_id, ''), nullif(p_subscription_id, ''),
    nullif(p_price_id, ''), v_status, p_period_end, now()
  )
  on conflict (business_id) do update
    set intro_plan = excluded.intro_plan,
        month3_option = excluded.month3_option,
        stripe_customer_id = coalesce(excluded.stripe_customer_id, public.acq_workspace_billing.stripe_customer_id),
        stripe_subscription_id = coalesce(excluded.stripe_subscription_id, public.acq_workspace_billing.stripe_subscription_id),
        stripe_price_id = coalesce(excluded.stripe_price_id, public.acq_workspace_billing.stripe_price_id),
        billing_status = excluded.billing_status,
        current_period_end = coalesce(excluded.current_period_end, public.acq_workspace_billing.current_period_end),
        updated_at = now();

  insert into public.acq_realtor_onboarding (business_id, user_id)
  values (v_id, p_user)
  on conflict (business_id) do nothing;

  return v_id;
end;
$$;

revoke all on function public.realtor_provision_workspace(uuid, text, text, text, text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.realtor_provision_workspace(uuid, text, text, text, text, text, text, text, timestamptz) to service_role;

create or replace function public.realtor_save_onboarding(p_business uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.acq_realtor_onboarding%rowtype;
  v_lang text;
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'not allowed';
  end if;
  if p_business is null or not public.acq_can_edit(p_business) then
    raise exception 'not allowed';
  end if;
  if not exists (
    select 1 from public.acq_workspaces
    where id = p_business and product_module = 'realtor_lo'
  ) then
    raise exception 'not a realtor workspace';
  end if;

  v_lang := case when coalesce(p_answers->>'language', '') = 'es' then 'es' else 'en' end;
  v_role := coalesce(p_answers->>'role', '');
  if v_role not in ('realtor', 'loan_officer', 'both') then
    raise exception 'role required';
  end if;
  if char_length(btrim(coalesce(p_answers->>'full_name', ''))) < 1 then
    raise exception 'name required';
  end if;
  if char_length(btrim(coalesce(p_answers->>'company', ''))) < 1 then
    raise exception 'company required';
  end if;
  if char_length(btrim(coalesce(p_answers->>'market', ''))) < 1 then
    raise exception 'market required';
  end if;

  insert into public.acq_realtor_onboarding (
    business_id, user_id, language, role, full_name, company, license_id,
    market, phone, instagram, website, ideal_client, offer, completed_at, updated_at
  ) values (
    p_business,
    auth.uid(),
    v_lang,
    v_role,
    left(btrim(p_answers->>'full_name'), 120),
    left(btrim(p_answers->>'company'), 160),
    left(btrim(coalesce(p_answers->>'license_id', '')), 80),
    left(btrim(p_answers->>'market'), 160),
    left(btrim(coalesce(p_answers->>'phone', '')), 40),
    left(btrim(coalesce(p_answers->>'instagram', '')), 80),
    left(btrim(coalesce(p_answers->>'website', '')), 240),
    left(btrim(coalesce(p_answers->>'ideal_client', '')), 2000),
    left(btrim(coalesce(p_answers->>'offer', '')), 2000),
    now(),
    now()
  )
  on conflict (business_id) do update
    set language = excluded.language,
        role = excluded.role,
        full_name = excluded.full_name,
        company = excluded.company,
        license_id = excluded.license_id,
        market = excluded.market,
        phone = excluded.phone,
        instagram = excluded.instagram,
        website = excluded.website,
        ideal_client = excluded.ideal_client,
        offer = excluded.offer,
        completed_at = now(),
        updated_at = now()
  returning * into v_row;

  update public.acq_workspaces
    set name = left(v_row.company, 80),
        updated_at = now()
    where id = p_business
      and product_module = 'realtor_lo';

  return jsonb_build_object(
    'ok', true,
    'business_id', p_business,
    'completed_at', v_row.completed_at
  );
end;
$$;

revoke all on function public.realtor_save_onboarding(uuid, jsonb) from public, anon;
grant execute on function public.realtor_save_onboarding(uuid, jsonb) to authenticated;

create or replace function public.realtor_record_sale(p_business uuid, p_amount_cents integer, p_notes text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or p_business is null or not public.acq_can_edit(p_business) then
    raise exception 'not allowed';
  end if;
  if not exists (
    select 1 from public.acq_workspaces
    where id = p_business and product_module = 'realtor_lo'
  ) then
    raise exception 'not a realtor workspace';
  end if;
  if p_amount_cents is null or p_amount_cents < 0 then
    raise exception 'amount required';
  end if;
  insert into public.acq_realtor_sales (business_id, amount_cents, notes)
  values (p_business, p_amount_cents, left(btrim(coalesce(p_notes, '')), 500))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.realtor_record_sale(uuid, integer, text) from public, anon;
grant execute on function public.realtor_record_sale(uuid, integer, text) to authenticated;

-- Self-serve Realtor/LO accounts may be created without an invite. Core
-- sign-up stays invitation-only. The flag lives in user metadata and does
-- not grant a core workspace.
create or replace function private.enforce_signup_access_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite text;
  member_id uuid;
  acq_invite_id uuid;
  join_code text;
  join_link public.acq_join_links%rowtype;
begin
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb)
    - 'invite_member_id' - 'acq_invite_id' - 'acq_join_business_id' - 'acq_join_role';
  invite := coalesce(new.raw_user_meta_data, '{}'::jsonb)->>'invite_token';
  if invite is not null and invite <> '' then
    select m.id into member_id
    from private.business_invite_secrets as s
    join public.business_members as m on m.id = s.member_id
    where s.token_hash = encode(extensions.digest(convert_to(invite, 'utf8'), 'sha256'), 'hex')
      and s.expires_at > now()
      and m.status = 'pending'
      and lower(m.email) = lower(coalesce(new.email, ''));
    if member_id is not null then
      new.raw_user_meta_data := (coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'access_code' - 'invite_token')
        || jsonb_build_object('invite_member_id', member_id);
      return new;
    end if;
    select i.id into acq_invite_id
    from public.acq_invites as i
    where i.token = invite
      and i.accepted_at is null
      and (i.expires_at is null or i.expires_at > now())
      and lower(i.email) = lower(coalesce(new.email, ''));
    if acq_invite_id is null then
      raise exception 'Invalid invite';
    end if;
    new.raw_user_meta_data := (coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'access_code' - 'invite_token')
      || jsonb_build_object('acq_invite_id', acq_invite_id);
    return new;
  end if;

  join_code := lower(btrim(coalesce(new.raw_user_meta_data->>'join_code', '')));
  if join_code <> '' then
    select * into join_link from public.acq_join_links as l where l.code = join_code;
    if join_link.business_id is not null then
      new.raw_user_meta_data := (new.raw_user_meta_data - 'access_code' - 'join_code')
        || jsonb_build_object('acq_join_business_id', join_link.business_id, 'acq_join_role', join_link.role);
      return new;
    end if;
  end if;

  if coalesce(new.raw_app_meta_data->>'signup_allowed', '') = 'true' then
    new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'access_code' - 'join_code';
    return new;
  end if;

  if coalesce(new.raw_user_meta_data->>'signup_product', '') = 'realtor_lo' then
    new.raw_user_meta_data := (coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'access_code' - 'join_code')
      || jsonb_build_object('signup_product', 'realtor_lo');
    return new;
  end if;

  raise exception 'Sign-up is by invitation';
end;
$$;

revoke execute on function private.enforce_signup_access_code() from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  invited uuid;
  acq_invited uuid;
  acq_role text;
  join_business uuid;
  join_role text;
  realtor_signup boolean;
begin
  insert into public.profiles (id, full_name, email, instagram)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'instagram', '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when public.profiles.full_name = '' then excluded.full_name
          else public.profiles.full_name
        end,
        instagram = case
          when public.profiles.instagram = '' then excluded.instagram
          else public.profiles.instagram
        end,
        updated_at = now();

  insert into public.onboarding_submissions (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  if lower(coalesce(new.email, '')) = 'diego@roleflow.io' then
    insert into public.admins (user_id) values (new.id)
    on conflict (user_id) do nothing;
  end if;

  begin
    invited := nullif(new.raw_user_meta_data->>'invite_member_id', '')::uuid;
  exception when invalid_text_representation then
    invited := null;
  end;
  if invited is not null then
    update public.business_members
      set user_id = new.id,
          status = 'active',
          accepted_at = now()
      where id = invited
        and status = 'pending'
        and lower(email) = lower(coalesce(new.email, ''));
  end if;

  begin
    acq_invited := nullif(new.raw_user_meta_data->>'acq_invite_id', '')::uuid;
  exception when invalid_text_representation then
    acq_invited := null;
  end;
  if acq_invited is not null then
    select i.role into acq_role
    from public.acq_invites as i
    where i.id = acq_invited
      and i.accepted_at is null
      and lower(i.email) = lower(coalesce(new.email, ''));
    if acq_role is not null then
      insert into public.acq_members (business_id, user_id, role, status, scopes)
      select i.business_id, new.id, i.role, 'active', i.scopes
      from public.acq_invites as i
      where i.id = acq_invited
      on conflict (business_id, user_id) do nothing;
      update public.acq_invites set accepted_at = now() where id = acq_invited;
    end if;
  end if;

  begin
    join_business := nullif(new.raw_user_meta_data->>'acq_join_business_id', '')::uuid;
  exception when invalid_text_representation then
    join_business := null;
  end;
  join_role := new.raw_user_meta_data->>'acq_join_role';
  if join_business is not null and join_role in ('tester', 'prompt_editor', 'editor') then
    insert into public.acq_members (business_id, user_id, role, status)
    values (join_business, new.id, join_role, 'active')
    on conflict (business_id, user_id) do nothing;
    if acq_role is null then acq_role := join_role; end if;
  end if;

  realtor_signup := coalesce(new.raw_user_meta_data->>'signup_product', '') = 'realtor_lo'
    and invited is null
    and acq_invited is null
    and join_business is null;

  if realtor_signup then
    return new;
  end if;

  if acq_role is null or acq_role not in ('tester', 'prompt_editor') then
    perform public.acq_ensure_owned_workspace(new.id, null);
  end if;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.acq_ensure_owned_workspace(p_user uuid, p_name text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_email text;
  v_name text;
  v_code text;
begin
  if p_user is null then
    raise exception 'not allowed';
  end if;
  if auth.uid() is distinct from p_user
     and coalesce(auth.role(), '') <> 'service_role'
     and session_user not in ('postgres', 'supabase_admin', 'supabase_auth_admin') then
    raise exception 'not allowed';
  end if;
  select lower(email) into v_email from public.profiles where id = p_user;
  if v_email is null or v_email = '' then
    select lower(coalesce(email, '')) into v_email from auth.users where id = p_user;
  end if;
  select id into v_id
  from public.acq_workspaces
  where owner_id = p_user
    and product_module = 'core'
  order by created_at
  limit 1;
  if v_id is null then
    if public.realtor_is_self_serve(p_user) then
      select id into v_id
      from public.acq_workspaces
      where owner_id = p_user
      order by created_at
      limit 1;
      if v_id is not null then
        return v_id;
      end if;
      raise exception 'realtor workspace is created after checkout';
    end if;
    v_name := left(btrim(coalesce(nullif(p_name, ''), 'Acquisition')), 80);
    if v_email = 'diego@roleflow.io' then
      v_name := 'Roleflow';
    end if;
    if v_name is null or char_length(btrim(v_name)) = 0 then
      v_name := 'Acquisition';
    end if;
    v_code := lower(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
    insert into public.acq_workspaces (owner_id, name, join_code, product_module)
    values (p_user, v_name, v_code, 'core')
    returning id into v_id;
  end if;
  insert into public.acq_members (business_id, user_id, role, status)
  values (v_id, p_user, 'owner', 'active')
  on conflict (business_id, user_id) do nothing;
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform public.acq_ensure(v_id);
  if v_email = 'diego@roleflow.io' then
    update public.acq_settings
      set setter_provider = 'engine'
      where agent_id = v_id;
    insert into public.acq_setter_links (
      business_id, provider, status, requested_handle, external_agent_id, updated_at
    ) values (
      v_id, 'engine', 'pending', 'roleflow.io', 'eujfwcrm', now()
    )
    on conflict (business_id) do update
      set provider = 'engine',
          requested_handle = coalesce(nullif(public.acq_setter_links.requested_handle, ''), 'roleflow.io'),
          external_agent_id = 'eujfwcrm',
          status = case
            when public.acq_setter_links.status = 'connected'
             and public.acq_setter_links.external_agent_id = 'eujfwcrm'
            then 'connected'
            else 'pending'
          end,
          updated_at = now();
  end if;
  return v_id;
end;
$$;
