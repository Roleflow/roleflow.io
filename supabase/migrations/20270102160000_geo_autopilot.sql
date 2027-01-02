-- Roleflow GEO Autopilot: hosted-page sync, draft preview, bilingual articles,
-- partner citations, community threads, site audits, and GBP posts.
-- Version 20270102160000. Additive and idempotent. Do not edit earlier GEO
-- or realtor_lo migrations. Apply after review. NOT APPLIED by this pull request.

-- ---------------------------------------------------------------------------
-- Hosted page extras
-- ---------------------------------------------------------------------------

alter table public.geo_pages
  add column if not exists business_type text not null default '',
  add column if not exists preview_token text not null default '',
  add column if not exists website_url text not null default '';

alter table public.ai_visibility_settings
  add column if not exists business_type text not null default '',
  add column if not exists state text not null default '';

create unique index if not exists geo_pages_preview_token_idx
  on public.geo_pages (preview_token)
  where preview_token <> '';

-- ---------------------------------------------------------------------------
-- Autopilot tables
-- ---------------------------------------------------------------------------

create table if not exists public.geo_articles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  page_id uuid not null references public.geo_pages (id) on delete cascade,
  article_slug text not null,
  scheduled_for date,
  cluster text not null default '',
  title_en text not null default '',
  title_es text not null default '',
  question_en text not null default '',
  question_es text not null default '',
  answer_island_en text not null default '',
  answer_island_es text not null default '',
  body_en text not null default '',
  body_es text not null default '',
  faqs jsonb not null default '[]'::jsonb,
  jsonld jsonb not null default '{}'::jsonb,
  html_en text not null default '',
  html_es text not null default '',
  status text not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint geo_articles_status_check check (status in ('planned', 'draft', 'published', 'exported')),
  constraint geo_articles_slug_unique unique (page_id, article_slug)
);

create index if not exists geo_articles_business_idx
  on public.geo_articles (business_id, status, scheduled_for);

create table if not exists public.geo_partner_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  partner_business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  partner_name text not null default '',
  partner_type text not null default '',
  partner_city text not null default '',
  partner_state text not null default '',
  partner_url text not null default '',
  citation_en text not null default '',
  citation_es text not null default '',
  reason text not null default '',
  status text not null default 'suggested',
  source_approved boolean not null default false,
  partner_approved boolean not null default false,
  credits_earned integer not null default 0,
  credits_spent integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint geo_partner_links_status_check check (status in ('suggested', 'approved', 'live', 'rejected')),
  constraint geo_partner_links_pair_unique unique (business_id, partner_business_id),
  constraint geo_partner_links_not_self check (business_id <> partner_business_id)
);

create index if not exists geo_partner_links_status_idx
  on public.geo_partner_links (business_id, status);

create table if not exists public.geo_community_threads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  source text not null default 'reddit',
  thread_id text not null default '',
  title text not null default '',
  url text not null default '',
  snippet text not null default '',
  lang text not null default 'en',
  relevance integer not null default 0,
  reply_en text not null default '',
  reply_es text not null default '',
  status text not null default 'draft',
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint geo_community_threads_source_check check (source in ('reddit', 'quora', 'web')),
  constraint geo_community_threads_lang_check check (lang in ('en', 'es')),
  constraint geo_community_threads_status_check check (status in ('draft', 'copied', 'posted', 'skipped')),
  constraint geo_community_threads_url_unique unique (business_id, url)
);

create table if not exists public.geo_site_audits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  website_url text not null default '',
  score integer not null default 0,
  categories jsonb not null default '{}'::jsonb,
  findings jsonb not null default '{}'::jsonb,
  patches jsonb not null default '{}'::jsonb,
  status text not null default 'completed',
  error text not null default '',
  created_at timestamptz not null default now(),
  constraint geo_site_audits_score_check check (score between 0 and 100),
  constraint geo_site_audits_status_check check (status in ('queued', 'running', 'completed', 'error'))
);

create index if not exists geo_site_audits_business_idx
  on public.geo_site_audits (business_id, created_at desc);

create table if not exists public.geo_gbp_posts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.acq_workspaces (id) on delete cascade,
  week_start date not null,
  lang text not null default 'en',
  kind text not null default 'update',
  title text not null default '',
  body text not null default '',
  cta text not null default '',
  status text not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint geo_gbp_posts_lang_check check (lang in ('en', 'es')),
  constraint geo_gbp_posts_kind_check check (kind in ('update', 'review_request')),
  constraint geo_gbp_posts_status_check check (status in ('draft', 'copied', 'published')),
  constraint geo_gbp_posts_week_unique unique (business_id, week_start, lang, kind)
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.geo_map_business_type(p_role text)
returns text
language sql
immutable
as $$
  select case lower(btrim(coalesce(p_role, '')))
    when 'realtor' then 'realtor'
    when 'loan_officer' then 'loan_officer'
    when 'both' then 'both'
    when 'hvac' then 'local_service'
    when 'roofing' then 'local_service'
    when 'solar' then 'local_service'
    when 'remodeling' then 'local_service'
    when 'plumbing_electrical' then 'local_service'
    when 'med_spa' then 'local_service'
    when 'dental' then 'local_service'
    when 'legal' then 'local_service'
    when 'insurance' then 'local_service'
    when 'coaching_consulting' then 'coaching'
    when 'coaching' then 'coaching'
    when 'consulting' then 'consulting'
    when 'agency' then 'agency'
    when 'local_service' then 'local_service'
    when 'info_product' then 'info_product'
    else 'business'
  end;
$$;

create or replace function public.geo_page_public_url(p_city text, p_name text)
returns text
language sql
immutable
as $$
  select 'https://www.roleflow.io/agents/' || p_city || '/' || p_name;
$$;

create or replace function public.geo_sync_realtor_lo_page()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text := '';
  v_status text := 'pending';
begin
  if tg_op = 'DELETE' then
    perform set_config('roleflow.geo_sync', '1', true);
    update public.realtor_lo_success
       set geo_page_url = '',
           pillar_geo_page_status = 'pending'
     where business_id = old.business_id;
    return old;
  end if;

  if new.city_slug <> '' and new.name_slug <> '' then
    v_url := public.geo_page_public_url(new.city_slug, new.name_slug);
  end if;
  v_status := case when new.published then 'live' else 'in_progress' end;
  perform set_config('roleflow.geo_sync', '1', true);
  update public.realtor_lo_success
     set geo_page_url = v_url,
         pillar_geo_page_status = v_status
   where business_id = new.business_id;
  return new;
end;
$$;

drop trigger if exists geo_pages_sync_realtor_lo on public.geo_pages;
create trigger geo_pages_sync_realtor_lo
  after insert or update of published, city_slug, name_slug or delete
  on public.geo_pages
  for each row execute function public.geo_sync_realtor_lo_page();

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
  if coalesce(current_setting('roleflow.geo_sync', true), '') <> '1' then
    new.pillar_geo_page_status := old.pillar_geo_page_status;
    new.geo_page_url := old.geo_page_url;
  end if;
  new.pillar_crm_status := old.pillar_crm_status;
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

create or replace function public.geo_ensure_page(p_business uuid)
returns public.geo_pages
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_page public.geo_pages;
  v_success public.realtor_lo_success;
  v_workspace public.acq_workspaces;
  v_name text;
  v_city text;
  v_county text;
  v_state text := '';
  v_role text;
  v_type text;
  v_city_slug text;
  v_name_slug text;
  v_token text;
begin
  if p_business is null then
    raise exception 'not allowed';
  end if;
  if auth.uid() is not null and public.acq_can_edit(p_business) is not true and public.is_admin() is not true then
    raise exception 'not allowed';
  end if;

  select * into v_page
  from public.geo_pages
  where business_id = p_business
  order by updated_at desc
  limit 1;
  if found then
    if btrim(v_page.preview_token) = '' then
      update public.geo_pages
         set preview_token = encode(extensions.gen_random_bytes(16), 'hex'),
             updated_at = now()
       where id = v_page.id
       returning * into v_page;
    end if;
    return v_page;
  end if;

  select * into v_success from public.realtor_lo_success where business_id = p_business;
  select * into v_workspace from public.acq_workspaces where id = p_business;
  v_name := coalesce(nullif(btrim(v_success.full_name), ''), nullif(btrim(v_workspace.name), ''), 'Local business');
  v_city := coalesce(nullif(btrim(v_success.target_city), ''), 'market');
  v_county := coalesce(nullif(btrim(v_success.target_county), ''), '');
  v_type := coalesce(nullif(btrim(v_success.role), ''), 'business');
  v_role := public.geo_map_business_type(v_type);
  v_city_slug := public.realtor_slugify(v_city);
  if v_city_slug = '' then
    v_city_slug := 'market';
  end if;
  v_name_slug := public.realtor_unique_name_slug(v_city_slug, v_name, v_county, v_state);
  v_token := encode(extensions.gen_random_bytes(16), 'hex');

  insert into public.geo_pages (
    business_id, role, business_type, display_name, city, county, state,
    city_slug, name_slug, brokerage, nmls_id, booking_url, preview_token,
    bio_en, bio_es, published, updated_at
  ) values (
    p_business,
    v_role,
    v_type,
    v_name,
    v_city,
    v_county,
    v_state,
    v_city_slug,
    v_name_slug,
    coalesce(v_success.brokerage_or_lender, ''),
    coalesce(v_success.nmls_number, ''),
    coalesce(v_success.booking_link, ''),
    v_token,
    v_name || ' serves clients in ' || v_city || '. This hosted page answers common local questions in English and Spanish.',
    v_name || ' atiende a clientes en ' || v_city || '. Esta página responde preguntas locales frecuentes en español e inglés.',
    false,
    now()
  )
  returning * into v_page;

  insert into public.ai_visibility_settings (
    business_id, county, city, state, client_name, role, business_type, started_at, updated_at
  ) values (
    p_business, v_county, v_city, v_state, v_name, v_role, v_type, now(), now()
  )
  on conflict (business_id) do update
    set city = case when btrim(public.ai_visibility_settings.city) = '' then excluded.city else public.ai_visibility_settings.city end,
        county = case when btrim(public.ai_visibility_settings.county) = '' then excluded.county else public.ai_visibility_settings.county end,
        client_name = case when btrim(public.ai_visibility_settings.client_name) = '' then excluded.client_name else public.ai_visibility_settings.client_name end,
        role = excluded.role,
        business_type = excluded.business_type,
        updated_at = now();

  return v_page;
end;
$$;

revoke all on function public.geo_ensure_page(uuid) from public, anon;
grant execute on function public.geo_ensure_page(uuid) to authenticated, service_role;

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
  perform public.geo_ensure_page(p_business);
  select * into v_row from public.realtor_lo_success where business_id = p_business;
  return v_row;
end;
$$;

revoke all on function public.realtor_lo_complete_onboarding(uuid) from public, anon;
grant execute on function public.realtor_lo_complete_onboarding(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Public preview / article / llms readers
-- ---------------------------------------------------------------------------

create or replace function public.geo_preview_page(p_city text, p_name text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  page public.geo_pages%rowtype;
  faqs jsonb;
begin
  if btrim(coalesce(p_token, '')) = '' then
    return null;
  end if;
  select * into page
  from public.geo_pages
  where city_slug = lower(trim(p_city))
    and name_slug = lower(trim(p_name))
    and preview_token = trim(p_token)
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

  return jsonb_build_object(
    'id', page.id,
    'business_id', page.business_id,
    'role', page.role,
    'business_type', page.business_type,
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
    'published', page.published,
    'preview', true,
    'updated_at', page.updated_at
  );
end;
$$;

revoke all on function public.geo_preview_page(text, text, text) from public;
grant execute on function public.geo_preview_page(text, text, text) to anon, authenticated, service_role;

create or replace function public.geo_public_article(p_city text, p_name text, p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  page public.geo_pages%rowtype;
  article public.geo_articles%rowtype;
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
  select * into article
  from public.geo_articles
  where page_id = page.id
    and article_slug = lower(trim(p_slug))
    and status = 'published'
  limit 1;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'page', jsonb_build_object(
      'display_name', page.display_name,
      'city_slug', page.city_slug,
      'name_slug', page.name_slug,
      'city', page.city,
      'state', page.state
    ),
    'article', to_jsonb(article) - 'business_id'
  );
end;
$$;

revoke all on function public.geo_public_article(text, text, text) from public;
grant execute on function public.geo_public_article(text, text, text) to anon, authenticated, service_role;

create or replace function public.geo_preview_article(p_city text, p_name text, p_slug text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  page public.geo_pages%rowtype;
  article public.geo_articles%rowtype;
begin
  if btrim(coalesce(p_token, '')) = '' then
    return null;
  end if;
  select * into page
  from public.geo_pages
  where city_slug = lower(trim(p_city))
    and name_slug = lower(trim(p_name))
    and preview_token = trim(p_token)
  limit 1;
  if not found then
    return null;
  end if;
  select * into article
  from public.geo_articles
  where page_id = page.id
    and article_slug = lower(trim(p_slug))
  limit 1;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'page', jsonb_build_object(
      'display_name', page.display_name,
      'city_slug', page.city_slug,
      'name_slug', page.name_slug,
      'city', page.city,
      'state', page.state
    ),
    'article', to_jsonb(article) - 'business_id',
    'preview', true
  );
end;
$$;

revoke all on function public.geo_preview_article(text, text, text, text) from public;
grant execute on function public.geo_preview_article(text, text, text, text) to anon, authenticated, service_role;

create or replace function public.geo_public_llms(p_city text, p_name text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  page public.geo_pages%rowtype;
  lines text := '';
  rec record;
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
  lines := '# ' || page.display_name || E'\n\n';
  lines := lines || '> Hosted bilingual guide for ' || page.display_name || ' in ' || page.city || '. Rankings and business results are not guaranteed.' || E'\n\n';
  lines := lines || '## Guide' || E'\n';
  lines := lines || '- [' || page.display_name || '](' || public.geo_page_public_url(page.city_slug, page.name_slug) || ')' || E'\n\n';
  lines := lines || '## Articles' || E'\n';
  for rec in
    select title_en, article_slug
    from public.geo_articles
    where page_id = page.id and status = 'published'
    order by scheduled_for, article_slug
  loop
    lines := lines || '- [' || rec.title_en || '](' || public.geo_page_public_url(page.city_slug, page.name_slug) || '/articles/' || rec.article_slug || ')' || E'\n';
  end loop;
  return lines;
end;
$$;

revoke all on function public.geo_public_llms(text, text) from public;
grant execute on function public.geo_public_llms(text, text) to anon, authenticated, service_role;

create or replace function public.geo_public_article_sitemap()
returns table (city_slug text, name_slug text, article_slug text, updated_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.city_slug, p.name_slug, a.article_slug, a.updated_at
  from public.geo_articles a
  join public.geo_pages p on p.id = a.page_id
  where p.published = true
    and a.status = 'published'
  order by p.city_slug, p.name_slug, a.article_slug;
$$;

revoke all on function public.geo_public_article_sitemap() from public;
grant execute on function public.geo_public_article_sitemap() to anon, authenticated, service_role;

create or replace function public.geo_public_partner_links(p_page uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'partner_name', l.partner_name,
    'partner_url', l.partner_url,
    'citation_en', l.citation_en,
    'citation_es', l.citation_es,
    'reason', l.reason,
    'status', l.status
  ) order by l.updated_at desc), '[]'::jsonb)
  from public.geo_partner_links l
  join public.geo_pages p on p.business_id = l.business_id
  where p.id = p_page
    and l.status in ('approved', 'live')
    and l.source_approved = true
    and l.partner_approved = true
    and l.partner_url <> '';
$$;

revoke all on function public.geo_public_partner_links(uuid) from public;
grant execute on function public.geo_public_partner_links(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.geo_articles enable row level security;
alter table public.geo_partner_links enable row level security;
alter table public.geo_community_threads enable row level security;
alter table public.geo_site_audits enable row level security;
alter table public.geo_gbp_posts enable row level security;

revoke all on table public.geo_articles from public, anon;
revoke all on table public.geo_partner_links from public, anon;
revoke all on table public.geo_community_threads from public, anon;
revoke all on table public.geo_site_audits from public, anon;
revoke all on table public.geo_gbp_posts from public, anon;

grant select, insert, update, delete on table public.geo_articles to authenticated, service_role;
grant select, insert, update, delete on table public.geo_partner_links to authenticated, service_role;
grant select, insert, update, delete on table public.geo_community_threads to authenticated, service_role;
grant select, insert, update, delete on table public.geo_site_audits to authenticated, service_role;
grant select, insert, update, delete on table public.geo_gbp_posts to authenticated, service_role;

drop policy if exists geo_articles_select on public.geo_articles;
create policy geo_articles_select on public.geo_articles
  for select to authenticated using (public.acq_can_read(business_id) or public.is_admin());
drop policy if exists geo_articles_write on public.geo_articles;
create policy geo_articles_write on public.geo_articles
  for all to authenticated
  using (public.acq_can_edit(business_id) or public.is_admin())
  with check (public.acq_can_edit(business_id) or public.is_admin());

drop policy if exists geo_partner_links_select on public.geo_partner_links;
create policy geo_partner_links_select on public.geo_partner_links
  for select to authenticated
  using (public.acq_can_read(business_id) or public.acq_can_read(partner_business_id) or public.is_admin());
drop policy if exists geo_partner_links_write on public.geo_partner_links;
create policy geo_partner_links_write on public.geo_partner_links
  for all to authenticated
  using (public.acq_can_edit(business_id) or public.acq_can_edit(partner_business_id) or public.is_admin())
  with check (public.acq_can_edit(business_id) or public.is_admin());

drop policy if exists geo_community_threads_select on public.geo_community_threads;
create policy geo_community_threads_select on public.geo_community_threads
  for select to authenticated using (public.acq_can_read(business_id) or public.is_admin());
drop policy if exists geo_community_threads_write on public.geo_community_threads;
create policy geo_community_threads_write on public.geo_community_threads
  for all to authenticated
  using (public.acq_can_edit(business_id) or public.is_admin())
  with check (public.acq_can_edit(business_id) or public.is_admin());

drop policy if exists geo_site_audits_select on public.geo_site_audits;
create policy geo_site_audits_select on public.geo_site_audits
  for select to authenticated using (public.acq_can_read(business_id) or public.is_admin());
drop policy if exists geo_site_audits_write on public.geo_site_audits;
create policy geo_site_audits_write on public.geo_site_audits
  for all to authenticated
  using (public.acq_can_edit(business_id) or public.is_admin())
  with check (public.acq_can_edit(business_id) or public.is_admin());

drop policy if exists geo_gbp_posts_select on public.geo_gbp_posts;
create policy geo_gbp_posts_select on public.geo_gbp_posts
  for select to authenticated using (public.acq_can_read(business_id) or public.is_admin());
drop policy if exists geo_gbp_posts_write on public.geo_gbp_posts;
create policy geo_gbp_posts_write on public.geo_gbp_posts
  for all to authenticated
  using (public.acq_can_edit(business_id) or public.is_admin())
  with check (public.acq_can_edit(business_id) or public.is_admin());
