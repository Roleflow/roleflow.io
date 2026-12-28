-- Realtor/LO Trial Reels pipeline: county market, 200-follower gate,
-- competitor mining, 3-day generation queue, and dashboard controls.
-- NOT APPLIED to production by this change. Apply after review.
-- This timestamp is distinct from the Phase 2 and Phase 4 migrations.

alter table public.acq_realtor_onboarding
  add column if not exists county text not null default '',
  add column if not exists state text not null default '',
  add column if not exists timezone text not null default '';

create table if not exists public.realtor_reel_pipeline (
  business_id uuid primary key references public.acq_workspaces (id) on delete cascade,
  eligibility text not null default 'pending',
  followers_count integer,
  followers_checked_at timestamptz,
  instagram_connected boolean not null default false,
  automation_paused boolean not null default false,
  discovery_status text not null default 'idle',
  last_discovery_at timestamptz,
  next_reel_due_at timestamptz,
  peak_hour integer,
  peak_minute integer not null default 0,
  peak_source text not null default 'fallback',
  last_error text not null default '',
  updated_at timestamptz not null default now(),
  constraint realtor_reel_pipeline_eligibility_check
    check (eligibility in ('pending', 'qualified', 'ineligible_under_200_followers', 'followers_unknown')),
  constraint realtor_reel_pipeline_discovery_check
    check (discovery_status in ('idle', 'queued', 'running', 'ready', 'failed')),
  constraint realtor_reel_pipeline_followers_check
    check (followers_count is null or followers_count >= 0),
  constraint realtor_reel_pipeline_peak_hour_check
    check (peak_hour is null or (peak_hour >= 0 and peak_hour <= 23))
);

create table if not exists public.realtor_county_competitor_seeds (
  id uuid primary key default gen_random_uuid(),
  county text not null,
  state text not null,
  role text not null default 'realtor',
  handle text not null,
  display_name text not null default '',
  source text not null default 'county_audit',
  rank integer not null default 1,
  constraint realtor_county_competitor_seeds_role_check
    check (role in ('realtor', 'loan_officer', 'both')),
  constraint realtor_county_competitor_seeds_rank_check
    check (rank >= 1 and rank <= 5)
);

create unique index if not exists realtor_county_competitor_seeds_uniq
  on public.realtor_county_competitor_seeds (lower(county), upper(state), role, lower(handle));

create table if not exists public.realtor_competitors (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  county text not null default '',
  state text not null default '',
  role text not null default 'realtor',
  handle text not null,
  display_name text not null default '',
  followers_count integer,
  source text not null default 'county_audit',
  rank integer not null default 1,
  discovered_at timestamptz not null default now(),
  constraint realtor_competitors_role_check check (role in ('realtor', 'loan_officer', 'both')),
  constraint realtor_competitors_rank_check check (rank >= 1 and rank <= 5),
  constraint realtor_competitors_source_check
    check (source in ('county_audit', 'hashtag_discovery', 'scraper', 'manual'))
);

create unique index if not exists realtor_competitors_business_handle_idx
  on public.realtor_competitors (business_id, lower(handle));

create index if not exists realtor_competitors_place_idx
  on public.realtor_competitors (business_id, rank);

create table if not exists public.realtor_viral_references (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  competitor_id uuid references public.realtor_competitors (id) on delete set null,
  competitor_handle text not null default '',
  permalink text not null default '',
  caption text not null default '',
  views integer not null default 0,
  likes integer not null default 0,
  comments integer not null default 0,
  comment_like_ratio numeric(8,4) not null default 0,
  hook text not null default '',
  topic text not null default '',
  cta text not null default '',
  score numeric(14,2) not null default 0,
  mined_at timestamptz not null default now()
);

create index if not exists realtor_viral_references_business_idx
  on public.realtor_viral_references (business_id, score desc);

create table if not exists public.realtor_reel_jobs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  status text not null default 'queued',
  sequence integer not null default 1,
  script jsonb not null default '{}'::jsonb,
  geo_handoff jsonb not null default '{}'::jsonb,
  caption text not null default '',
  dm_keyword text not null default '',
  render_path text not null default '',
  render_url text not null default '',
  scheduled_for timestamptz,
  scheduled_local text not null default '',
  peak_hour integer,
  peak_minute integer not null default 0,
  timezone text not null default '',
  zernio_post_id text not null default '',
  idempotency_key text not null default '',
  attempts integer not null default 0,
  last_error text not null default '',
  skip_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint realtor_reel_jobs_status_check check (status in (
    'queued', 'scripting', 'rendering', 'rendered', 'scheduled',
    'published', 'failed', 'skipped', 'paused'
  ))
);

create index if not exists realtor_reel_jobs_business_idx
  on public.realtor_reel_jobs (business_id, created_at desc);

create index if not exists realtor_reel_jobs_status_idx
  on public.realtor_reel_jobs (status, updated_at);

create unique index if not exists realtor_reel_jobs_open_idx
  on public.realtor_reel_jobs (business_id)
  where status in ('queued', 'scripting', 'rendering', 'rendered', 'scheduled');

insert into public.realtor_county_competitor_seeds (county, state, role, handle, display_name, source, rank)
values ('Maricopa', 'AZ', 'realtor', 'thegrimaldogroup', 'The Grimaldo Group', 'county_audit', 1)
on conflict do nothing;

alter table public.realtor_reel_pipeline enable row level security;
alter table public.realtor_county_competitor_seeds enable row level security;
alter table public.realtor_competitors enable row level security;
alter table public.realtor_viral_references enable row level security;
alter table public.realtor_reel_jobs enable row level security;

revoke all on table public.realtor_reel_pipeline from public, anon;
revoke all on table public.realtor_county_competitor_seeds from public, anon;
revoke all on table public.realtor_competitors from public, anon;
revoke all on table public.realtor_viral_references from public, anon;
revoke all on table public.realtor_reel_jobs from public, anon;

grant select on table public.realtor_reel_pipeline to authenticated;
grant select on table public.realtor_county_competitor_seeds to authenticated;
grant select on table public.realtor_competitors to authenticated;
grant select on table public.realtor_viral_references to authenticated;
grant select on table public.realtor_reel_jobs to authenticated;

grant select, insert, update, delete on table public.realtor_reel_pipeline to service_role;
grant select, insert, update, delete on table public.realtor_county_competitor_seeds to service_role;
grant select, insert, update, delete on table public.realtor_competitors to service_role;
grant select, insert, update, delete on table public.realtor_viral_references to service_role;
grant select, insert, update, delete on table public.realtor_reel_jobs to service_role;

drop policy if exists realtor_reel_pipeline_select on public.realtor_reel_pipeline;
create policy realtor_reel_pipeline_select on public.realtor_reel_pipeline
  for select to authenticated using (public.acq_can_read(business_id));

drop policy if exists realtor_county_competitor_seeds_select on public.realtor_county_competitor_seeds;
create policy realtor_county_competitor_seeds_select on public.realtor_county_competitor_seeds
  for select to authenticated using (true);

drop policy if exists realtor_competitors_select on public.realtor_competitors;
create policy realtor_competitors_select on public.realtor_competitors
  for select to authenticated using (public.acq_can_read(business_id));

drop policy if exists realtor_viral_references_select on public.realtor_viral_references;
create policy realtor_viral_references_select on public.realtor_viral_references
  for select to authenticated using (public.acq_can_read(business_id));

drop policy if exists realtor_reel_jobs_select on public.realtor_reel_jobs;
create policy realtor_reel_jobs_select on public.realtor_reel_jobs
  for select to authenticated using (public.acq_can_read(business_id));

do $storage$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('realtor-reels', 'realtor-reels', false, 104857600, array['video/mp4', 'audio/wav', 'audio/mpeg'])
  on conflict (id) do nothing;
exception when undefined_table then
  raise notice 'storage.buckets is missing. Create a private realtor-reels bucket before uploading renders.';
end
$storage$;

create or replace function public.realtor_billing_is_active(p_business uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.acq_workspace_billing b
    where b.business_id = p_business
      and (
        b.billing_status in ('active', 'trialing')
        or (
          b.billing_status in ('past_due', 'grace')
          and (b.grace_until is null or b.grace_until >= now())
        )
        or (
          b.billing_status = 'canceled'
          and b.cancel_at_period_end
          and b.current_period_end is not null
          and b.current_period_end >= now()
        )
      )
  );
$$;

revoke all on function public.realtor_billing_is_active(uuid) from public, anon, authenticated;
grant execute on function public.realtor_billing_is_active(uuid) to service_role;

create or replace function public.realtor_reels_enqueue_pipeline(p_business uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_module text;
  v_onboarding public.acq_realtor_onboarding%rowtype;
  v_ig public.ig_gateway_accounts%rowtype;
  v_pipe public.realtor_reel_pipeline%rowtype;
  v_open integer;
begin
  if p_business is null then
    return jsonb_build_object('ok', false, 'reason', 'missing');
  end if;
  if coalesce(auth.role(), '') <> 'service_role'
     and (auth.uid() is null or not public.acq_can_edit(p_business)) then
    raise exception 'not allowed';
  end if;

  select product_module into v_module from public.acq_workspaces where id = p_business;
  if v_module is distinct from 'realtor_lo' then
    return jsonb_build_object('ok', false, 'reason', 'not_realtor');
  end if;

  insert into public.realtor_reel_pipeline (business_id)
  values (p_business)
  on conflict (business_id) do nothing;

  select * into v_onboarding from public.acq_realtor_onboarding where business_id = p_business;
  select * into v_ig from public.ig_gateway_accounts where business_id = p_business;
  select * into v_pipe from public.realtor_reel_pipeline where business_id = p_business;

  update public.realtor_reel_pipeline
    set instagram_connected = coalesce(v_ig.status, '') = 'connected',
        updated_at = now()
    where business_id = p_business;

  if v_onboarding.completed_at is null then
    return jsonb_build_object('ok', true, 'reason', 'onboarding');
  end if;
  if coalesce(v_ig.status, '') <> 'connected' then
    return jsonb_build_object('ok', true, 'reason', 'instagram');
  end if;
  if v_pipe.eligibility is distinct from 'qualified' then
    return jsonb_build_object('ok', true, 'reason', coalesce(v_pipe.eligibility, 'pending'));
  end if;
  if v_pipe.automation_paused then
    return jsonb_build_object('ok', true, 'reason', 'paused');
  end if;
  if not public.realtor_billing_is_active(p_business) then
    return jsonb_build_object('ok', true, 'reason', 'billing');
  end if;

  if v_pipe.discovery_status in ('idle', 'failed') then
    update public.realtor_reel_pipeline
      set discovery_status = 'queued', updated_at = now()
      where business_id = p_business
        and discovery_status in ('idle', 'failed');
  end if;

  select count(*) into v_open
  from public.realtor_reel_jobs
  where business_id = p_business
    and status in ('queued', 'scripting', 'rendering', 'rendered', 'scheduled');

  if v_open = 0 and (v_pipe.next_reel_due_at is null or v_pipe.next_reel_due_at <= now()) then
    insert into public.realtor_reel_jobs (business_id, status, sequence, timezone)
    values (
      p_business,
      'queued',
      coalesce((select max(sequence) from public.realtor_reel_jobs where business_id = p_business), 0) + 1,
      coalesce(nullif(v_onboarding.timezone, ''), 'America/Chicago')
    );
    update public.realtor_reel_pipeline
      set next_reel_due_at = now() + interval '3 days',
          updated_at = now()
      where business_id = p_business;
  end if;

  return jsonb_build_object('ok', true, 'reason', 'queued');
end;
$$;

revoke all on function public.realtor_reels_enqueue_pipeline(uuid) from public, anon;
grant execute on function public.realtor_reels_enqueue_pipeline(uuid) to authenticated, service_role;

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
  v_county text;
  v_state text;
  v_timezone text;
  v_market text;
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

  v_county := left(btrim(coalesce(p_answers->>'county', '')), 80);
  v_state := upper(left(btrim(coalesce(p_answers->>'state', '')), 2));
  v_timezone := left(btrim(coalesce(p_answers->>'timezone', '')), 64);
  v_market := left(btrim(coalesce(p_answers->>'market', '')), 160);
  if v_county <> '' and v_state <> '' then
    v_market := left(v_county || ', ' || v_state, 160);
  end if;
  if char_length(v_market) < 1 then
    raise exception 'market required';
  end if;
  if v_county = '' then
    v_county := left(split_part(v_market, ',', 1), 80);
  end if;

  insert into public.acq_realtor_onboarding (
    business_id, user_id, language, role, full_name, company, license_id,
    market, county, state, timezone, phone, instagram, website, ideal_client, offer,
    completed_at, updated_at
  ) values (
    p_business,
    auth.uid(),
    v_lang,
    v_role,
    left(btrim(p_answers->>'full_name'), 120),
    left(btrim(p_answers->>'company'), 160),
    left(btrim(coalesce(p_answers->>'license_id', '')), 80),
    v_market,
    v_county,
    v_state,
    v_timezone,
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
        county = excluded.county,
        state = excluded.state,
        timezone = excluded.timezone,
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

  perform public.realtor_reels_enqueue_pipeline(p_business);

  return jsonb_build_object(
    'ok', true,
    'business_id', p_business,
    'completed_at', v_row.completed_at
  );
end;
$$;

revoke all on function public.realtor_save_onboarding(uuid, jsonb) from public, anon;
grant execute on function public.realtor_save_onboarding(uuid, jsonb) to authenticated;

create or replace function public.realtor_reels_set_eligibility(
  p_business uuid,
  p_followers integer,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'not allowed';
  end if;
  if p_status not in ('pending', 'qualified', 'ineligible_under_200_followers', 'followers_unknown') then
    raise exception 'status required';
  end if;
  insert into public.realtor_reel_pipeline (business_id, eligibility, followers_count, followers_checked_at, updated_at)
  values (p_business, p_status, p_followers, now(), now())
  on conflict (business_id) do update
    set eligibility = excluded.eligibility,
        followers_count = excluded.followers_count,
        followers_checked_at = now(),
        updated_at = now();
  if p_status = 'qualified' then
    perform public.realtor_reels_enqueue_pipeline(p_business);
  end if;
  return jsonb_build_object('ok', true, 'eligibility', p_status, 'followers', p_followers);
end;
$$;

revoke all on function public.realtor_reels_set_eligibility(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.realtor_reels_set_eligibility(uuid, integer, text) to service_role;

create or replace function public.realtor_reels_set_paused(p_business uuid, p_paused boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.acq_can_edit(p_business) then
    raise exception 'not allowed';
  end if;
  insert into public.realtor_reel_pipeline (business_id, automation_paused, updated_at)
  values (p_business, coalesce(p_paused, false), now())
  on conflict (business_id) do update
    set automation_paused = excluded.automation_paused,
        updated_at = now();
  if coalesce(p_paused, false) then
    update public.realtor_reel_jobs
      set status = 'paused', updated_at = now()
      where business_id = p_business
        and status in ('queued', 'scripting', 'rendered', 'scheduled');
  else
    perform public.realtor_reels_enqueue_pipeline(p_business);
  end if;
  return jsonb_build_object('ok', true, 'paused', coalesce(p_paused, false));
end;
$$;

revoke all on function public.realtor_reels_set_paused(uuid, boolean) from public, anon;
grant execute on function public.realtor_reels_set_paused(uuid, boolean) to authenticated;

create or replace function public.realtor_reels_skip_job(p_business uuid, p_job uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.acq_can_edit(p_business) then
    raise exception 'not allowed';
  end if;
  update public.realtor_reel_jobs
    set status = 'skipped',
        skip_reason = 'client_skip',
        updated_at = now()
    where id = p_job
      and business_id = p_business
      and status in ('queued', 'scripting', 'rendering', 'rendered', 'scheduled', 'paused', 'failed');
  update public.realtor_reel_pipeline
    set next_reel_due_at = now(),
        updated_at = now()
    where business_id = p_business;
  perform public.realtor_reels_enqueue_pipeline(p_business);
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.realtor_reels_skip_job(uuid, uuid) from public, anon;
grant execute on function public.realtor_reels_skip_job(uuid, uuid) to authenticated;

create or replace function public.realtor_claim_reel_jobs(p_limit integer, p_status text)
returns setof public.realtor_reel_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  return query
  with picked as (
    select id
    from public.realtor_reel_jobs
    where status = coalesce(nullif(p_status, ''), 'queued')
    order by created_at
    limit least(greatest(coalesce(p_limit, 3), 1), 10)
    for update skip locked
  )
  update public.realtor_reel_jobs j
    set status = case
          when j.status = 'queued' then 'scripting'
          when j.status = 'scripting' then 'rendering'
          else j.status
        end,
        attempts = j.attempts + 1,
        updated_at = now()
    from picked
    where j.id = picked.id
    returning j.*;
end;
$$;

revoke all on function public.realtor_claim_reel_jobs(integer, text) from public, anon, authenticated;
grant execute on function public.realtor_claim_reel_jobs(integer, text) to service_role;

create or replace function public.realtor_claim_render_jobs(p_limit integer)
returns setof public.realtor_reel_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  return query
  with picked as (
    select id
    from public.realtor_reel_jobs
    where status = 'rendering'
      and coalesce(script->>'voiceover', '') <> ''
      and render_path = ''
    order by updated_at
    limit least(greatest(coalesce(p_limit, 1), 1), 5)
    for update skip locked
  )
  update public.realtor_reel_jobs j
    set attempts = j.attempts + 1,
        updated_at = now()
    from picked
    where j.id = picked.id
    returning j.*;
end;
$$;

revoke all on function public.realtor_claim_render_jobs(integer) from public, anon, authenticated;
grant execute on function public.realtor_claim_render_jobs(integer) to service_role;

do $cron$
begin
  begin
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
  exception when others then
    raise notice 'pg_cron or pg_net is not available (%). Enable both, then re-run to schedule the realtor reels tick.', sqlerrm;
    return;
  end;
  begin
    perform cron.unschedule('realtor-reels-tick');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'realtor-reels-tick',
    '*/15 * * * *',
    $job$
    select net.http_post(
      url := 'https://xrsipofgofvjiskmsgij.supabase.co/functions/v1/realtor-reels-tick',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || coalesce((select value from private.acquisition_settings where key = 'cron_secret'), '')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
    $job$
  );
end
$cron$;
