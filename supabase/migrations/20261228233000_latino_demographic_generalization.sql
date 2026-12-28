-- Generalize realtor_lo onboarding, DM prompt, and bilingual GEO pages
-- for high-ticket businesses serving the Latino demographic.
-- Version 20261228233000. Apply after 20261228230000.
-- Additive and idempotent. Internal identifiers stay unchanged:
-- product_module = 'realtor_lo', table names, /account/realtor-onboarding/,
-- and Edge Function names realtor-billing, realtor-reels, realtor-checkout,
-- geo-page, geo-lead, ai-visibility-check.
-- Existing realtor, loan_officer, and both values stay valid.
-- Core workspaces and live DM setter backend functions stay unchanged.
-- NOT APPLIED by this pull request.

-- ---------------------------------------------------------------------------
-- Widen role check constraints. Keep realtor / loan_officer / both.
-- ---------------------------------------------------------------------------

alter table public.acq_realtor_onboarding
  drop constraint if exists acq_realtor_onboarding_role_check;

alter table public.acq_realtor_onboarding
  add constraint acq_realtor_onboarding_role_check check (
    role in (
      'realtor',
      'loan_officer',
      'both',
      'coaching',
      'agency',
      'consulting',
      'local_service',
      'info_product',
      'business'
    )
  );

alter table public.geo_pages
  drop constraint if exists geo_pages_role_check;

alter table public.geo_pages
  add constraint geo_pages_role_check check (
    role in (
      'realtor',
      'loan_officer',
      'both',
      'coaching',
      'agency',
      'consulting',
      'local_service',
      'info_product',
      'business'
    )
  );

alter table public.ai_visibility_settings
  drop constraint if exists ai_visibility_settings_role_check;

alter table public.ai_visibility_settings
  add constraint ai_visibility_settings_role_check check (
    role in (
      'realtor',
      'loan_officer',
      'both',
      'coaching',
      'agency',
      'consulting',
      'local_service',
      'info_product',
      'business'
    )
  );

alter table public.ai_visibility_prompt_templates
  drop constraint if exists ai_visibility_prompt_templates_role_check;

alter table public.ai_visibility_prompt_templates
  add constraint ai_visibility_prompt_templates_role_check check (
    role in (
      'realtor',
      'loan_officer',
      'both',
      'coaching',
      'agency',
      'consulting',
      'local_service',
      'info_product',
      'business'
    )
  );

create or replace function public.realtor_normalize_role(p_role text, p_label text default '')
returns text
language plpgsql
immutable
as $$
declare
  v_role text := lower(btrim(coalesce(p_role, '')));
  v_label text := lower(btrim(coalesce(p_label, '')));
begin
  if v_role in (
    'realtor', 'loan_officer', 'both', 'coaching', 'agency',
    'consulting', 'local_service', 'info_product', 'business'
  ) then
    return v_role;
  end if;
  if v_label in (
    'realtor', 'loan_officer', 'both', 'coaching', 'agency',
    'consulting', 'local_service', 'info_product', 'business'
  ) then
    return v_label;
  end if;
  if v_role in ('loan officer', 'mortgage', 'lender') or v_label in ('loan officer', 'mortgage') then
    return 'loan_officer';
  end if;
  if v_role in ('real estate', 'real estate agent', 'agent') or v_label in ('real estate', 'real estate agent') then
    return 'realtor';
  end if;
  if v_role in ('coach', 'coaching / consulting') or v_label in ('coach', 'coaching') then
    return 'coaching';
  end if;
  if v_role in ('consultant', 'advisory') or v_label in ('consultant', 'consulting') then
    return 'consulting';
  end if;
  if v_role in ('clinic', 'local service') or v_label in ('clinic', 'local service') then
    return 'local_service';
  end if;
  if v_role in ('course', 'education', 'info product') or v_label in ('course', 'education') then
    return 'info_product';
  end if;
  return '';
end;
$$;

create or replace function public.realtor_business_label(p_role text, p_language text default 'en')
returns text
language sql
immutable
as $$
  select case
    when p_language = 'es' then
      case p_role
        when 'loan_officer' then 'oficial de préstamos'
        when 'both' then 'agente y oficial de préstamo'
        when 'realtor' then 'agente de bienes raíces'
        when 'coaching' then 'coach'
        when 'agency' then 'agencia'
        when 'consulting' then 'consultor'
        when 'local_service' then 'servicio local de alto ticket'
        when 'info_product' then 'producto educativo'
        else 'negocio de alto ticket'
      end
    else
      case p_role
        when 'loan_officer' then 'loan officer'
        when 'both' then 'real estate agent and loan officer'
        when 'realtor' then 'real estate agent'
        when 'coaching' then 'coach'
        when 'agency' then 'agency'
        when 'consulting' then 'consultant'
        when 'local_service' then 'local high-ticket service'
        when 'info_product' then 'education business'
        else 'high-ticket business'
      end
  end;
$$;

create or replace function public.realtor_setter_prompt(p_row public.acq_realtor_onboarding)
returns text
language plpgsql
immutable
as $$
declare
  v_role text;
  v_market text;
  v_ideal text;
begin
  v_market := coalesce(nullif(btrim(p_row.market), ''), concat_ws(', ', nullif(p_row.county, ''), nullif(p_row.state, '')));
  v_ideal := nullif(btrim(p_row.ideal_client), '');
  if p_row.language = 'es' then
    v_role := public.realtor_business_label(p_row.role, 'es');
    return concat_ws(
      E'\n',
      'Eres el asistente de mensajes de Instagram de ' || p_row.full_name ||
        case when btrim(p_row.company) <> '' then ' en ' || p_row.company else '' end || '.',
      'Atiendes conversaciones como ' || v_role ||
        case when v_market <> '' then ' en ' || v_market else '' end ||
        ' para clientes latinos, en español o inglés.',
      case when v_ideal is not null then 'Cliente ideal: ' || v_ideal || '.'
        else 'Cliente ideal: personas y familias latinas que buscan este servicio de alto ticket.' end,
      case when btrim(p_row.offer) <> '' then 'Oferta: ' || p_row.offer || '.' else null end,
      'Responde en español, con frases cortas y claras. Si escriben en inglés, puedes responder en inglés.',
      'Haz solo una pregunta de calificación por turno.',
      'Cuando la persona esté calificada, envía únicamente este enlace de agenda: ' || p_row.booking_link || '.',
      'No envíes ningún otro enlace de agenda o calendario.',
      'No prometas ingresos, rankings, cierres, tasas ni aprobaciones.',
      'No inventes reseñas, cifras de ventas ni resultados.'
    );
  end if;
  v_role := public.realtor_business_label(p_row.role, 'en');
  return concat_ws(
    E'\n',
    'You are the Instagram DM assistant for ' || p_row.full_name ||
      case when btrim(p_row.company) <> '' then ' at ' || p_row.company else '' end || '.',
    'You handle conversations as a ' || v_role ||
      case when v_market <> '' then ' in ' || v_market else '' end ||
      ' serving Latino clients in English and Spanish.',
    case when v_ideal is not null then 'Ideal client: ' || v_ideal || '.'
      else 'Ideal client: Latino clients looking for this high-ticket service.' end,
    case when btrim(p_row.offer) <> '' then 'Offer: ' || p_row.offer || '.' else null end,
    'Reply in English with short, plain sentences. If they write in Spanish, you may reply in Spanish.',
    'Ask only one qualifying question per turn.',
    'When the person is qualified, send only this booking link: ' || p_row.booking_link || '.',
    'Do not send any other booking or calendar link.',
    'Do not promise income, rankings, closings, rates, or approvals.',
    'Do not invent reviews, sales figures, or results.'
  );
end;
$$;

create or replace function public.realtor_geo_faqs(p_row public.acq_realtor_onboarding, p_city text)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_name text := p_row.full_name;
  v_city text := coalesce(nullif(btrim(p_city), ''), p_row.county);
  v_county text := p_row.county;
  v_label_en text := public.realtor_business_label(p_row.role, 'en');
  v_label_es text := public.realtor_business_label(p_row.role, 'es');
begin
  if p_row.role = 'loan_officer' then
    return jsonb_build_array(
      jsonb_build_object(
        'question_en', 'Who is a local loan officer for buyers in ' || v_city || ', ' || v_county || ' County?',
        'answer_en', v_name || ' is a loan officer serving borrowers in ' || v_city || ' and ' || v_county || ' County. This page lists contact details and a way to book a conversation. It does not quote a rate or promise approval.',
        'question_es', '¿Quién es un oficial de préstamos local para compradores en ' || v_city || ', condado de ' || v_county || '?',
        'answer_es', v_name || ' es oficial de préstamos y atiende a prestatarios en ' || v_city || ' y el condado de ' || v_county || '. Esta página muestra datos de contacto y una forma de agendar. No cotiza una tasa ni promete aprobación.',
        'source', 'manual',
        'sort_order', 0
      ),
      jsonb_build_object(
        'question_en', 'What should I prepare before a mortgage conversation in ' || v_county || ' County?',
        'answer_en', 'Typical items include income records, asset statements, identification, and a list of monthly debts. Requirements vary by loan type. Confirm current details directly.',
        'question_es', '¿Qué debo preparar antes de hablar de una hipoteca en el condado de ' || v_county || '?',
        'answer_es', 'Suelen pedirse comprobantes de ingreso, estados de cuentas, identificación y una lista de deudas mensuales. Los requisitos cambian según el tipo de préstamo. Confirme los detalles actuales directamente.',
        'source', 'manual',
        'sort_order', 1
      ),
      jsonb_build_object(
        'question_en', 'Can I ask mortgage questions in Spanish in ' || v_city || '?',
        'answer_en', 'Yes. This page is published in English and Spanish, and the contact form accepts either language.',
        'question_es', '¿Puedo hacer preguntas de hipoteca en español en ' || v_city || '?',
        'answer_es', 'Sí. Esta página está en inglés y en español, y el formulario acepta cualquiera de los dos idiomas.',
        'source', 'manual',
        'sort_order', 2
      ),
      jsonb_build_object(
        'question_en', 'How do I contact ' || v_name || ' about a home loan in ' || v_county || ' County?',
        'answer_en', 'Use the form on this page, or the booking link when one is listed. Include the city, whether you are buying or refinancing, and a preferred contact method.',
        'question_es', '¿Cómo contacto a ' || v_name || ' por un préstamo en el condado de ' || v_county || '?',
        'answer_es', 'Use el formulario de esta página, o el enlace de agenda si aparece. Incluya la ciudad, si compra o refinancia, y un medio de contacto.',
        'source', 'manual',
        'sort_order', 3
      )
    );
  end if;
  if p_row.role in ('realtor', 'both') then
    return jsonb_build_array(
      jsonb_build_object(
        'question_en', 'Who is a local Realtor for buyers in ' || v_city || ', ' || v_county || ' County?',
        'answer_en', v_name || ' is a Realtor serving buyers and sellers in ' || v_city || ' and ' || v_county || ' County. This page lists the areas served and a way to book a conversation.',
        'question_es', '¿Quién es un Realtor local para compradores en ' || v_city || ', condado de ' || v_county || '?',
        'answer_es', v_name || ' es Realtor y atiende a compradores y vendedores en ' || v_city || ' y el condado de ' || v_county || '. Esta página indica las zonas y una forma de agendar una conversación.',
        'source', 'manual',
        'sort_order', 0
      ),
      jsonb_build_object(
        'question_en', 'What should a first-time buyer ask before touring homes in ' || v_county || ' County?',
        'answer_en', 'Ask about recent comparable sales, property taxes, HOA rules if any, and inspection timing. A local Realtor can walk through those items without promising a price or a closing date.',
        'question_es', '¿Qué debe preguntar un comprador primerizo antes de ver casas en el condado de ' || v_county || '?',
        'answer_es', 'Conviene preguntar por ventas comparables recientes, impuestos, reglas de HOA si aplican y plazos de inspección. Un Realtor local puede revisar esos puntos sin prometer un precio ni una fecha de cierre.',
        'source', 'manual',
        'sort_order', 1
      ),
      jsonb_build_object(
        'question_en', 'Do you work with Spanish-speaking buyers in ' || v_city || '?',
        'answer_en', 'Yes. This page is published in English and Spanish so buyers can read the same facts in either language.',
        'question_es', '¿Atiende a compradores de habla hispana en ' || v_city || '?',
        'answer_es', 'Sí. Esta página está en inglés y en español para que el comprador lea los mismos datos en cualquiera de los dos idiomas.',
        'source', 'manual',
        'sort_order', 2
      ),
      jsonb_build_object(
        'question_en', 'How do I contact ' || v_name || ' about a home in ' || v_county || ' County?',
        'answer_en', 'Use the form on this page, or the booking link when one is listed. Include the city, timing, and whether you are buying, selling, or both.',
        'question_es', '¿Cómo contacto a ' || v_name || ' por una casa en el condado de ' || v_county || '?',
        'answer_es', 'Use el formulario de esta página, o el enlace de agenda si aparece. Incluya la ciudad, el plazo y si compra, vende o ambas cosas.',
        'source', 'manual',
        'sort_order', 3
      )
    );
  end if;
  return jsonb_build_array(
    jsonb_build_object(
      'question_en', 'Who is a trusted bilingual ' || v_label_en || ' serving the Latino community in ' || v_city || ', ' || v_county || ' County?',
      'answer_en', v_name || ' is a ' || v_label_en || ' serving Latino clients in ' || v_city || ' and ' || v_county || ' County. This page lists the service area and a way to book a consultation.',
      'question_es', '¿Quién es un ' || v_label_es || ' bilingüe de confianza para la comunidad latina en ' || v_city || ', condado de ' || v_county || '?',
      'answer_es', v_name || ' es ' || v_label_es || ' y atiende a clientes latinos en ' || v_city || ' y el condado de ' || v_county || '. Esta página indica la zona de servicio y una forma de agendar una consulta.',
      'source', 'manual',
      'sort_order', 0
    ),
    jsonb_build_object(
      'question_en', 'Can I work with ' || v_name || ' in Spanish?',
      'answer_en', 'Yes. This page is published in English and Spanish, and the contact form accepts either language.',
      'question_es', '¿Puedo trabajar con ' || v_name || ' en español?',
      'answer_es', 'Sí. Esta página está en inglés y en español, y el formulario acepta cualquiera de los dos idiomas.',
      'source', 'manual',
      'sort_order', 1
    ),
    jsonb_build_object(
      'question_en', 'What should I prepare before booking a consultation?',
      'answer_en', 'Bring a short note about your goal, timing, and any questions you want answered. Requirements vary by service. Confirm current details directly with ' || v_name || '.',
      'question_es', '¿Qué debo preparar antes de agendar una consulta?',
      'answer_es', 'Lleve una nota breve sobre su objetivo, el plazo y las preguntas que quiere resolver. Los requisitos cambian según el servicio. Confirme los detalles actuales con ' || v_name || '.',
      'source', 'manual',
      'sort_order', 2
    ),
    jsonb_build_object(
      'question_en', 'How do I book a call with ' || v_name || '?',
      'answer_en', 'Use the form on this page, or the booking link when one is listed. Include the city, timing, and the language you prefer.',
      'question_es', '¿Cómo agendo una llamada con ' || v_name || '?',
      'answer_es', 'Use el formulario de esta página, o el enlace de agenda si aparece. Incluya la ciudad, el plazo y el idioma que prefiere.',
      'source', 'manual',
      'sort_order', 3
    )
  );
end;
$$;

create or replace function public.realtor_seed_client_workspace(p_business uuid, p_row public.acq_realtor_onboarding)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prompt text;
  v_city text;
  v_city_slug text;
  v_name_slug text;
  v_role text;
  v_page public.geo_pages%rowtype;
  v_faqs jsonb;
  v_faq jsonb;
  v_bio_en text;
  v_bio_es text;
  v_label_en text;
  v_label_es text;
begin
  if p_business is null then
    return;
  end if;
  if not exists (
    select 1 from public.acq_workspaces
    where id = p_business and product_module = 'realtor_lo'
  ) then
    return;
  end if;

  if p_row.booking_link <> '' then
    insert into public.acq_onboarding (business_id, booking_link, updated_by)
    values (p_business, p_row.booking_link, auth.uid())
    on conflict (business_id) do update
      set booking_link = excluded.booking_link,
          updated_at = now(),
          updated_by = auth.uid();

    update public.acq_settings
      set booking_fallback_url = p_row.booking_link,
          timezone = case
            when p_row.timezone ~ '^[A-Za-z0-9/_+-]{1,80}$' then p_row.timezone
            else timezone
          end,
          updated_at = now()
      where agent_id = p_business;
    if not found then
      insert into public.acq_settings (agent_id, booking_fallback_url, timezone, updated_at)
      values (
        p_business,
        p_row.booking_link,
        case when p_row.timezone ~ '^[A-Za-z0-9/_+-]{1,80}$' then p_row.timezone else 'America/Chicago' end,
        now()
      );
    end if;
  end if;

  if not exists (
    select 1 from public.acq_agent_prompts where business_id = p_business
  ) then
    v_prompt := public.realtor_setter_prompt(p_row);
    insert into public.acq_agent_prompts (business_id, agent_key, body, tested_at, updated_at, updated_by)
    values (p_business, 'setter', v_prompt, null, now(), auth.uid());
  end if;

  if not exists (
    select 1 from public.acq_agent_switches
    where business_id = p_business and agent_key = 'setter'
  ) then
    insert into public.acq_agent_switches (business_id, agent_key, enabled, updated_at, updated_by)
    values (p_business, 'setter', false, now(), auth.uid());
  end if;

  if not public.realtor_is_growth_plan(p_business) then
    return;
  end if;

  v_role := public.realtor_normalize_role(p_row.role, '');
  if v_role = '' then
    v_role := 'business';
  end if;
  v_label_en := public.realtor_business_label(v_role, 'en');
  v_label_es := public.realtor_business_label(v_role, 'es');
  v_city := coalesce(nullif(btrim(p_row.county), ''), split_part(p_row.market, ',', 1));
  v_city_slug := public.realtor_slugify(v_city);
  if v_city_slug = '' then
    v_city_slug := 'market';
  end if;
  v_faqs := public.realtor_geo_faqs(p_row, v_city);
  v_bio_en := p_row.full_name || ' is a ' || v_label_en ||
    ' serving the Latino community in ' || v_city ||
    case when p_row.state <> '' then ', ' || p_row.state else '' end ||
    '. ' || coalesce(nullif(btrim(p_row.offer), ''), 'This page lists the service area and a way to book a consultation in English or Spanish.');
  v_bio_es := p_row.full_name || ' es ' || v_label_es ||
    ' y atiende a la comunidad latina en ' || v_city ||
    case when p_row.state <> '' then ', ' || p_row.state else '' end ||
    '. ' || coalesce(nullif(btrim(p_row.offer), ''), 'Esta página indica la zona de servicio y una forma de agendar una consulta en español o inglés.');

  select * into v_page
  from public.geo_pages
  where business_id = p_business
  order by updated_at desc
  limit 1;

  if not found then
    v_name_slug := public.realtor_unique_name_slug(v_city_slug, p_row.full_name, p_row.county, p_row.state);
    insert into public.geo_pages (
      business_id, role, display_name, city, county, state, city_slug, name_slug,
      brokerage, license_number, nmls_id, booking_url, contact_phone,
      bio_en, bio_es, area_served, faqs, published, published_at, updated_at
    ) values (
      p_business,
      v_role,
      p_row.full_name,
      v_city,
      p_row.county,
      p_row.state,
      v_city_slug,
      v_name_slug,
      p_row.company,
      case when v_role = 'loan_officer' then '' else p_row.license_id end,
      case when v_role = 'loan_officer' then p_row.license_id else '' end,
      p_row.booking_link,
      p_row.phone,
      v_bio_en,
      v_bio_es,
      jsonb_build_object(
        'cities', jsonb_build_array(v_city),
        'counties', jsonb_build_array(p_row.county)
      ),
      v_faqs,
      true,
      now(),
      now()
    )
    returning * into v_page;
  else
    update public.geo_pages
      set display_name = case when btrim(display_name) = '' then p_row.full_name else display_name end,
          city = case when btrim(city) = '' then v_city else city end,
          county = case when btrim(county) = '' then p_row.county else county end,
          state = case when btrim(state) = '' then p_row.state else state end,
          city_slug = case when btrim(city_slug) = '' then v_city_slug else city_slug end,
          name_slug = case when btrim(name_slug) = '' then public.realtor_unique_name_slug(v_city_slug, p_row.full_name, p_row.county, p_row.state) else name_slug end,
          brokerage = case when btrim(brokerage) = '' then p_row.company else brokerage end,
          license_number = case when btrim(license_number) = '' and v_role <> 'loan_officer' then p_row.license_id else license_number end,
          nmls_id = case when btrim(nmls_id) = '' and v_role = 'loan_officer' then p_row.license_id else nmls_id end,
          booking_url = case when btrim(booking_url) = '' then p_row.booking_link else booking_url end,
          contact_phone = case when btrim(contact_phone) = '' then p_row.phone else contact_phone end,
          bio_en = case when btrim(bio_en) = '' then v_bio_en else bio_en end,
          bio_es = case when btrim(bio_es) = '' then v_bio_es else bio_es end,
          area_served = case when area_served = '{}'::jsonb then jsonb_build_object('cities', jsonb_build_array(v_city), 'counties', jsonb_build_array(p_row.county)) else area_served end,
          faqs = case when faqs = '[]'::jsonb then v_faqs else faqs end,
          published = case when published = false and btrim(coalesce(bio_en, '')) = '' then true else published end,
          published_at = case when published = false and btrim(coalesce(bio_en, '')) = '' then now() else published_at end,
          updated_at = now()
      where id = v_page.id
    returning * into v_page;
  end if;

  if not exists (select 1 from public.geo_faq_items where page_id = v_page.id) then
    for v_faq in select value from jsonb_array_elements(v_faqs)
    loop
      insert into public.geo_faq_items (
        page_id, business_id, question_en, answer_en, question_es, answer_es, source, sort_order
      ) values (
        v_page.id,
        p_business,
        v_faq->>'question_en',
        v_faq->>'answer_en',
        coalesce(v_faq->>'question_es', ''),
        coalesce(v_faq->>'answer_es', ''),
        'manual',
        coalesce((v_faq->>'sort_order')::integer, 0)
      );
    end loop;
  end if;

  insert into public.ai_visibility_settings (
    business_id, county, city, client_name, role, started_at, updated_at
  ) values (
    p_business,
    p_row.county,
    v_city,
    p_row.full_name,
    v_role,
    now(),
    now()
  )
  on conflict (business_id) do update
    set county = case when btrim(public.ai_visibility_settings.county) = '' then excluded.county else public.ai_visibility_settings.county end,
        city = case when btrim(public.ai_visibility_settings.city) = '' then excluded.city else public.ai_visibility_settings.city end,
        client_name = case when btrim(public.ai_visibility_settings.client_name) = '' then excluded.client_name else public.ai_visibility_settings.client_name end,
        role = excluded.role,
        started_at = coalesce(public.ai_visibility_settings.started_at, excluded.started_at),
        updated_at = now();
end;
$$;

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
  v_booking text;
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
  v_role := public.realtor_normalize_role(
    coalesce(p_answers->>'role', p_answers->>'business_type', ''),
    coalesce(p_answers->>'business_label', '')
  );
  if v_role = '' then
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
  v_booking := left(btrim(coalesce(p_answers->>'booking_link', '')), 500);
  if v_county <> '' and v_state <> '' then
    v_market := left(v_county || ', ' || v_state, 160);
  end if;
  if char_length(v_market) < 1 then
    raise exception 'market required';
  end if;
  if v_county = '' then
    v_county := left(split_part(v_market, ',', 1), 80);
  end if;
  if v_booking = '' or v_booking !~* '^https://' then
    raise exception 'booking link required';
  end if;

  insert into public.acq_realtor_onboarding (
    business_id, user_id, language, role, full_name, company, license_id,
    market, county, state, timezone, phone, instagram, website, ideal_client, offer,
    booking_link, completed_at, updated_at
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
    v_booking,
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
        booking_link = excluded.booking_link,
        completed_at = now(),
        updated_at = now()
  returning * into v_row;

  update public.acq_workspaces
    set name = left(v_row.company, 80),
        updated_at = now()
    where id = p_business
      and product_module = 'realtor_lo';

  perform public.realtor_reels_enqueue_pipeline(p_business);
  perform public.realtor_seed_client_workspace(p_business, v_row);

  return jsonb_build_object(
    'ok', true,
    'business_id', p_business,
    'completed_at', v_row.completed_at
  );
end;
$$;

revoke all on function public.realtor_normalize_role(text, text) from public, anon;
revoke all on function public.realtor_business_label(text, text) from public, anon;
revoke all on function public.realtor_setter_prompt(public.acq_realtor_onboarding) from public, anon;
revoke all on function public.realtor_geo_faqs(public.acq_realtor_onboarding, text) from public, anon;
revoke all on function public.realtor_seed_client_workspace(uuid, public.acq_realtor_onboarding) from public, anon;
revoke all on function public.realtor_save_onboarding(uuid, jsonb) from public, anon;
grant execute on function public.realtor_save_onboarding(uuid, jsonb) to authenticated;
