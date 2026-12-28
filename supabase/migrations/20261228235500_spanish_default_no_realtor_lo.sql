-- Spanish-default public copy and Latino high-ticket seeded prompts/FAQs.
-- Version 20261228235500. Apply after 20261228233000.
-- Additive and idempotent. Internal identifiers stay unchanged:
-- product_module = 'realtor_lo', table names, /account/realtor-onboarding/,
-- and Edge Function names realtor-billing, realtor-reels, realtor-checkout,
-- geo-page, geo-lead, ai-visibility-check.
-- Existing legacy housing-role rows stay valid and map to
-- generic high-ticket business copy.
-- Core workspaces and live DM setter backend functions stay unchanged.
-- NOT APPLIED by this pull request.

alter table public.acq_realtor_onboarding
  alter column language set default 'es';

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

create or replace function public.realtor_business_label(p_role text, p_language text default 'es')
returns text
language sql
immutable
as $$
  select case
    when p_language = 'en' then
      case
        when p_role = 'coaching' then 'coach'
        when p_role = 'agency' then 'agency'
        when p_role = 'consulting' then 'consultant'
        when p_role = 'local_service' then 'local high-ticket service'
        when p_role = 'info_product' then 'education business'
        else 'high-ticket business'
      end
    else
      case
        when p_role = 'coaching' then 'coach'
        when p_role = 'agency' then 'agencia'
        when p_role = 'consulting' then 'consultor'
        when p_role = 'local_service' then 'servicio local de alto ticket'
        when p_role = 'info_product' then 'producto educativo'
        else 'negocio de alto ticket'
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
  if coalesce(p_row.language, 'es') <> 'en' then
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

  v_lang := case when coalesce(p_answers->>'language', '') = 'en' then 'en' else 'es' end;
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
revoke all on function public.realtor_save_onboarding(uuid, jsonb) from public, anon;
grant execute on function public.realtor_save_onboarding(uuid, jsonb) to authenticated;
