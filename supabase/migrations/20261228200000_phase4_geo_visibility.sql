-- Phase 4 foundation: hosted bilingual GEO pages, website lead attribution,
-- and weekly AI visibility scorecards.
-- Version 20261228200000. 20261227120000 is the realtor_lo module on main,
-- so this file uses a later timestamp and the two migrations do not collide.
-- Additive only. Does not drop tables, rewrite core workspaces, or change
-- existing marketing pages. Apply on deploy. NOT APPLIED by this pull request.
--
-- County workbook rows (P4.2) and Phase 5 Reel scripts (P5.10) plug into
-- geo_county_facts and geo_faq_items. Prompt count, budget, and the Top-5
-- pass rule stay on ai_visibility_settings so P4.11 and P4.13 can change
-- without a schema rewrite.

-- ---------------------------------------------------------------------------
-- CRM attribution columns
-- ---------------------------------------------------------------------------

alter table public.acq_contacts
  add column if not exists lead_source text,
  add column if not exists geo_page_id uuid,
  add column if not exists geo_page_slug text;

alter table public.acq_contacts drop constraint if exists acq_contacts_lead_source_check;
alter table public.acq_contacts
  add constraint acq_contacts_lead_source_check
  check (lead_source is null or lead_source in ('website', 'instagram', 'manual', 'referral', 'other'));

alter table public.acq_deals
  add column if not exists contact_id uuid,
  add column if not exists lead_source text;

alter table public.acq_deals drop constraint if exists acq_deals_lead_source_check;
alter table public.acq_deals
  add constraint acq_deals_lead_source_check
  check (lead_source is null or lead_source in ('website', 'instagram', 'manual', 'referral', 'other'));

create index if not exists acq_contacts_lead_source_idx
  on public.acq_contacts (business_id, lead_source);

create index if not exists acq_deals_lead_source_idx
  on public.acq_deals (agent_id, lead_source, closed_on desc);

-- ---------------------------------------------------------------------------
-- Hosted GEO pages
-- ---------------------------------------------------------------------------

create table if not exists public.geo_pages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  role text not null,
  display_name text not null,
  city text not null,
  county text not null default '',
  state text not null default '',
  city_slug text not null,
  name_slug text not null,
  brokerage text not null default '',
  license_number text not null default '',
  nmls_id text not null default '',
  booking_url text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  bio_en text not null default '',
  bio_es text not null default '',
  area_served jsonb not null default '{}'::jsonb,
  faqs jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint geo_pages_role_check check (role in ('realtor', 'loan_officer')),
  constraint geo_pages_slug_unique unique (city_slug, name_slug)
);

create index if not exists geo_pages_business_idx on public.geo_pages (business_id, published);

create table if not exists public.geo_faq_items (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.geo_pages (id) on delete cascade,
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  question_en text not null,
  answer_en text not null,
  question_es text not null default '',
  answer_es text not null default '',
  source text not null default 'manual',
  reel_script_id text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint geo_faq_items_source_check check (source in ('manual', 'reel_script', 'county_workbook', 'county_role_fallback'))
);

create index if not exists geo_faq_items_page_idx on public.geo_faq_items (page_id, sort_order);

create table if not exists public.geo_county_facts (
  id uuid primary key default gen_random_uuid(),
  county text not null default '',
  state text not null default '',
  city text not null default '',
  county_slug text not null default '',
  city_slug text not null default '',
  role text not null default '',
  median_price text not null default '',
  first_time_share text not null default '',
  bilingual_share text not null default '',
  typical_down_payment text not null default '',
  notes_en text not null default '',
  notes_es text not null default '',
  intent_cluster text not null default '',
  question_en text not null default '',
  question_es text not null default '',
  answer_en text not null default '',
  answer_es text not null default '',
  source_file text not null default '',
  imported_at timestamptz not null default now()
);

create index if not exists geo_county_facts_place_idx
  on public.geo_county_facts (county_slug, city_slug, role);

create table if not exists public.geo_lead_submissions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  page_id uuid references public.geo_pages (id) on delete set null,
  contact_id uuid references public.acq_contacts (id) on delete set null,
  page_slug text not null,
  name text not null,
  email text not null,
  phone text not null default '',
  message text not null,
  lang text not null default 'en',
  lead_source text not null default 'website',
  spam boolean not null default false,
  created_at timestamptz not null default now(),
  constraint geo_lead_submissions_lang_check check (lang in ('en', 'es')),
  constraint geo_lead_submissions_source_check check (lead_source = 'website')
);

create index if not exists geo_lead_submissions_page_idx
  on public.geo_lead_submissions (business_id, created_at desc);

alter table public.acq_contacts
  drop constraint if exists acq_contacts_geo_page_fk;
alter table public.acq_contacts
  add constraint acq_contacts_geo_page_fk
  foreign key (geo_page_id) references public.geo_pages (id) on delete set null;

alter table public.acq_deals
  drop constraint if exists acq_deals_contact_fk;
alter table public.acq_deals
  add constraint acq_deals_contact_fk
  foreign key (contact_id) references public.acq_contacts (id) on delete set null;

-- ---------------------------------------------------------------------------
-- AI visibility
-- ---------------------------------------------------------------------------

create table if not exists public.ai_visibility_settings (
  business_id uuid primary key references public.acq_workspaces (id) on delete cascade,
  prompt_count integer not null default 8,
  top_n integer not null default 5,
  min_models_for_pass integer not null default 2,
  weekly_call_budget integer not null default 48,
  monthly_usd_cap numeric(10, 2) not null default 25,
  pass_definition text not null default 'client_named_in_top_5_on_at_least_2_of_3_models',
  month3_weeks integer not null default 12,
  county text not null default '',
  city text not null default '',
  client_name text not null default '',
  role text not null default 'realtor',
  started_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint ai_visibility_settings_prompt_count_check check (prompt_count between 4 and 20),
  constraint ai_visibility_settings_role_check check (role in ('realtor', 'loan_officer'))
);

create table if not exists public.ai_visibility_prompt_templates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.acq_workspaces (id) on delete cascade,
  role text not null default 'realtor',
  lang text not null default 'en',
  prompt text not null,
  sort_order integer not null default 0,
  enabled boolean not null default true,
  source text not null default 'default_county',
  created_at timestamptz not null default now(),
  constraint ai_visibility_prompt_templates_lang_check check (lang in ('en', 'es')),
  constraint ai_visibility_prompt_templates_role_check check (role in ('realtor', 'loan_officer', 'both'))
);

create index if not exists ai_visibility_prompt_templates_biz_idx
  on public.ai_visibility_prompt_templates (business_id, enabled, sort_order);

create table if not exists public.ai_visibility_runs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  week_start date not null,
  status text not null default 'queued',
  prompt_count integer not null default 0,
  planned_calls integer not null default 0,
  completed_calls integer not null default 0,
  estimated_usd numeric(10, 4) not null default 0,
  error text not null default '',
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ai_visibility_runs_status_check check (status in ('queued', 'running', 'completed', 'partial', 'budget_capped', 'error')),
  constraint ai_visibility_runs_week_unique unique (business_id, week_start)
);

create table if not exists public.ai_visibility_results (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.ai_visibility_runs (id) on delete cascade,
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  model text not null,
  prompt text not null,
  lang text not null default 'en',
  status text not null default 'ok',
  mentioned boolean not null default false,
  in_top_n boolean not null default false,
  rank integer,
  top_names jsonb not null default '[]'::jsonb,
  answer_excerpt text not null default '',
  grounding text not null default '',
  error text not null default '',
  created_at timestamptz not null default now(),
  constraint ai_visibility_results_model_check check (model in ('openai', 'gemini', 'anthropic')),
  constraint ai_visibility_results_status_check check (status in ('ok', 'missing_key', 'error', 'skipped', 'budget_capped'))
);

create index if not exists ai_visibility_results_run_idx
  on public.ai_visibility_results (run_id, model);

create table if not exists public.ai_visibility_weekly_scores (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  run_id uuid references public.ai_visibility_runs (id) on delete set null,
  week_start date not null,
  passed boolean not null default false,
  models_with_top_hit integer not null default 0,
  models_available integer not null default 0,
  min_models_for_pass integer not null default 2,
  top_n integer not null default 5,
  pass_definition text not null default 'client_named_in_top_5_on_at_least_2_of_3_models',
  by_model jsonb not null default '{}'::jsonb,
  month_index integer not null default 0,
  month3_ready boolean not null default false,
  month3_status text not null default 'pre_month3',
  website_deal_count integer not null default 0,
  website_volume_cents bigint not null default 0,
  created_at timestamptz not null default now(),
  constraint ai_visibility_weekly_scores_week_unique unique (business_id, week_start),
  constraint ai_visibility_weekly_scores_month3_check check (month3_status in ('pre_month3', 'month3_tracking', 'month3_option_review'))
);

-- ---------------------------------------------------------------------------
-- Public read of published pages (no CRM fields)
-- ---------------------------------------------------------------------------

create or replace function public.geo_public_page(p_city text, p_name text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  page public.geo_pages%rowtype;
  faqs jsonb;
  county_rows jsonb;
begin
  select * into page
  from public.geo_pages
  where city_slug = lower(trim(p_city))
    and name_slug = lower(trim(p_name))
    and published = true
  limit 1;
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id,
    'question_en', f.question_en,
    'answer_en', f.answer_en,
    'question_es', f.question_es,
    'answer_es', f.answer_es,
    'source', f.source,
    'reel_script_id', f.reel_script_id,
    'sort_order', f.sort_order
  ) order by f.sort_order, f.created_at), '[]'::jsonb)
  into faqs
  from public.geo_faq_items f
  where f.page_id = page.id;

  if faqs = '[]'::jsonb then
    faqs := coalesce(page.faqs, '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(to_jsonb(c) - 'id' - 'imported_at'), '[]'::jsonb)
  into county_rows
  from public.geo_county_facts c
  where (c.county_slug = '' or c.county_slug = lower(regexp_replace(page.county, '[^a-zA-Z0-9]+', '-', 'g')))
    and (c.city_slug = '' or c.city_slug = page.city_slug)
    and (c.role = '' or c.role = page.role or c.role = 'both');

  return jsonb_build_object(
    'id', page.id,
    'business_id', page.business_id,
    'role', page.role,
    'display_name', page.display_name,
    'city', page.city,
    'county', page.county,
    'state', page.state,
    'city_slug', page.city_slug,
    'name_slug', page.name_slug,
    'brokerage', page.brokerage,
    'license_number', page.license_number,
    'nmls_id', page.nmls_id,
    'booking_url', page.booking_url,
    'contact_email', page.contact_email,
    'contact_phone', page.contact_phone,
    'bio_en', page.bio_en,
    'bio_es', page.bio_es,
    'area_served', page.area_served,
    'faqs', faqs,
    'county_rows', county_rows,
    'published', page.published,
    'updated_at', page.updated_at
  );
end;
$$;

revoke all on function public.geo_public_page(text, text) from public;
grant execute on function public.geo_public_page(text, text) to anon, authenticated, service_role;

create or replace function public.geo_public_sitemap()
returns table (city_slug text, name_slug text, updated_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select city_slug, name_slug, updated_at
  from public.geo_pages
  where published = true
  order by city_slug, name_slug;
$$;

revoke all on function public.geo_public_sitemap() from public;
grant execute on function public.geo_public_sitemap() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Website-sourced closed sales
-- ---------------------------------------------------------------------------

create or replace view public.acq_website_sourced_closed_sales as
select
  d.agent_id as business_id,
  d.closed_on,
  d.id as deal_id,
  d.contact_id,
  d.amount_cents,
  d.currency,
  coalesce(d.lead_source, c.lead_source) as lead_source
from public.acq_deals d
left join public.acq_contacts c on c.id = d.contact_id
where coalesce(d.lead_source, c.lead_source) = 'website';

revoke all on public.acq_website_sourced_closed_sales from public, anon;
grant select on public.acq_website_sourced_closed_sales to authenticated, service_role;

create or replace function public.acq_website_sales_summary(
  p_business uuid,
  p_from date default null,
  p_to date default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  deal_count integer;
  volume bigint;
begin
  if auth.uid() is not null and public.acq_can_read(p_business) is not true then
    raise exception 'not allowed';
  end if;
  select count(*)::integer, coalesce(sum(amount_cents), 0)
    into deal_count, volume
  from public.acq_website_sourced_closed_sales
  where business_id = p_business
    and (p_from is null or closed_on >= p_from)
    and (p_to is null or closed_on <= p_to);
  return jsonb_build_object(
    'deal_count', deal_count,
    'volume_cents', volume,
    'share_bps', 1000,
    'website_share_cents', round(volume * 0.1)
  );
end;
$$;

revoke all on function public.acq_website_sales_summary(uuid, date, date) from public, anon;
grant execute on function public.acq_website_sales_summary(uuid, date, date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.geo_pages enable row level security;
alter table public.geo_faq_items enable row level security;
alter table public.geo_county_facts enable row level security;
alter table public.geo_lead_submissions enable row level security;
alter table public.ai_visibility_settings enable row level security;
alter table public.ai_visibility_prompt_templates enable row level security;
alter table public.ai_visibility_runs enable row level security;
alter table public.ai_visibility_results enable row level security;
alter table public.ai_visibility_weekly_scores enable row level security;

revoke all on table public.geo_pages from public, anon;
revoke all on table public.geo_faq_items from public, anon;
revoke all on table public.geo_county_facts from public, anon;
revoke all on table public.geo_lead_submissions from public, anon;
revoke all on table public.ai_visibility_settings from public, anon;
revoke all on table public.ai_visibility_prompt_templates from public, anon;
revoke all on table public.ai_visibility_runs from public, anon;
revoke all on table public.ai_visibility_results from public, anon;
revoke all on table public.ai_visibility_weekly_scores from public, anon;

grant select, insert, update, delete on table public.geo_pages to authenticated, service_role;
grant select, insert, update, delete on table public.geo_faq_items to authenticated, service_role;
grant select on table public.geo_county_facts to authenticated;
grant select, insert, update, delete on table public.geo_county_facts to service_role;
grant select on table public.geo_lead_submissions to authenticated;
grant select, insert, update, delete on table public.geo_lead_submissions to service_role;
grant select, insert, update on table public.ai_visibility_settings to authenticated, service_role;
grant select, insert, update, delete on table public.ai_visibility_prompt_templates to authenticated, service_role;
grant select on table public.ai_visibility_runs to authenticated;
grant select, insert, update, delete on table public.ai_visibility_runs to service_role;
grant select on table public.ai_visibility_results to authenticated;
grant select, insert, update, delete on table public.ai_visibility_results to service_role;
grant select on table public.ai_visibility_weekly_scores to authenticated;
grant select, insert, update, delete on table public.ai_visibility_weekly_scores to service_role;

drop policy if exists geo_pages_select on public.geo_pages;
create policy geo_pages_select on public.geo_pages
  for select to authenticated using (public.acq_can_read(business_id));
drop policy if exists geo_pages_write on public.geo_pages;
create policy geo_pages_write on public.geo_pages
  for all to authenticated using (public.acq_can_edit(business_id)) with check (public.acq_can_edit(business_id));

drop policy if exists geo_faq_items_select on public.geo_faq_items;
create policy geo_faq_items_select on public.geo_faq_items
  for select to authenticated using (public.acq_can_read(business_id));
drop policy if exists geo_faq_items_write on public.geo_faq_items;
create policy geo_faq_items_write on public.geo_faq_items
  for all to authenticated using (public.acq_can_edit(business_id)) with check (public.acq_can_edit(business_id));

drop policy if exists geo_county_facts_select on public.geo_county_facts;
create policy geo_county_facts_select on public.geo_county_facts
  for select to authenticated using (true);

drop policy if exists geo_lead_submissions_select on public.geo_lead_submissions;
create policy geo_lead_submissions_select on public.geo_lead_submissions
  for select to authenticated using (public.acq_can_read(business_id));

drop policy if exists ai_visibility_settings_select on public.ai_visibility_settings;
create policy ai_visibility_settings_select on public.ai_visibility_settings
  for select to authenticated using (public.acq_can_read(business_id));
drop policy if exists ai_visibility_settings_write on public.ai_visibility_settings;
create policy ai_visibility_settings_write on public.ai_visibility_settings
  for all to authenticated using (public.acq_can_edit(business_id)) with check (public.acq_can_edit(business_id));

drop policy if exists ai_visibility_prompt_templates_select on public.ai_visibility_prompt_templates;
create policy ai_visibility_prompt_templates_select on public.ai_visibility_prompt_templates
  for select to authenticated using (business_id is null or public.acq_can_read(business_id));
drop policy if exists ai_visibility_prompt_templates_write on public.ai_visibility_prompt_templates;
create policy ai_visibility_prompt_templates_write on public.ai_visibility_prompt_templates
  for all to authenticated
  using (business_id is not null and public.acq_can_edit(business_id))
  with check (business_id is not null and public.acq_can_edit(business_id));

drop policy if exists ai_visibility_runs_select on public.ai_visibility_runs;
create policy ai_visibility_runs_select on public.ai_visibility_runs
  for select to authenticated using (public.acq_can_read(business_id));

drop policy if exists ai_visibility_results_select on public.ai_visibility_results;
create policy ai_visibility_results_select on public.ai_visibility_results
  for select to authenticated using (public.acq_can_read(business_id));

drop policy if exists ai_visibility_weekly_scores_select on public.ai_visibility_weekly_scores;
create policy ai_visibility_weekly_scores_select on public.ai_visibility_weekly_scores
  for select to authenticated using (public.acq_can_read(business_id));

-- Weekly runner. Uses the existing acquisition cron secret. Does not print it.
do $cron$
begin
  begin
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
  exception when others then
    raise notice 'pg_cron or pg_net is not available (%). Enable both, then re-run to schedule the weekly AI visibility check.', sqlerrm;
    return;
  end;
  begin
    perform cron.unschedule('ai-visibility-weekly');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'ai-visibility-weekly',
    '0 14 * * 1',
    $job$
    select net.http_post(
      url := 'https://xrsipofgofvjiskmsgij.supabase.co/functions/v1/ai-visibility-check',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || coalesce((select value from private.acquisition_settings where key = 'cron_secret'), '')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    );
    $job$
  );
end
$cron$;
