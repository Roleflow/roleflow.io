-- Close the scripted -> rendered gap for Trial Reels.
-- Additive. Apply after 20261228180000. Does not rewrite earlier realtor migrations.
-- NOT APPLIED to production by this change. Apply after review.

alter table public.realtor_reel_pipeline
  add column if not exists publish_mode text not null default 'autopilot';

alter table public.realtor_reel_pipeline
  drop constraint if exists realtor_reel_pipeline_publish_mode_check;

alter table public.realtor_reel_pipeline
  add constraint realtor_reel_pipeline_publish_mode_check
  check (publish_mode in ('autopilot', 'approve_first'));

alter table public.realtor_reel_jobs
  add column if not exists approved_at timestamptz;

alter table public.realtor_reel_jobs
  drop constraint if exists realtor_reel_jobs_status_check;

alter table public.realtor_reel_jobs
  add constraint realtor_reel_jobs_status_check check (status in (
    'queued', 'scripting', 'scripted', 'rendering', 'rendered', 'scheduled',
    'published', 'failed', 'skipped', 'paused'
  ));

drop index if exists public.realtor_reel_jobs_open_idx;

create unique index if not exists realtor_reel_jobs_open_idx
  on public.realtor_reel_jobs (business_id)
  where status in ('queued', 'scripting', 'scripted', 'rendering', 'rendered', 'scheduled');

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
    and status in ('queued', 'scripting', 'scripted', 'rendering', 'rendered', 'scheduled');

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
        and status in ('queued', 'scripting', 'scripted', 'rendering', 'rendered', 'scheduled');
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
      and status in ('queued', 'scripting', 'scripted', 'rendering', 'rendered', 'scheduled', 'paused', 'failed');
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
    where status in ('scripted', 'rendering')
      and coalesce(script->>'voiceover', '') <> ''
      and render_path = ''
      and render_url = ''
    order by updated_at
    limit least(greatest(coalesce(p_limit, 1), 1), 5)
    for update skip locked
  )
  update public.realtor_reel_jobs j
    set status = 'rendering',
        attempts = j.attempts + 1,
        updated_at = now()
    from picked
    where j.id = picked.id
    returning j.*;
end;
$$;

revoke all on function public.realtor_claim_render_jobs(integer) from public, anon, authenticated;
grant execute on function public.realtor_claim_render_jobs(integer) to service_role;

do $storage$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'realtor-reels',
    'realtor-reels',
    false,
    104857600,
    array['video/mp4', 'video/quicktime', 'audio/wav', 'audio/mpeg']
  )
  on conflict (id) do update
    set file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  execute 'drop policy if exists realtor_reels_storage_select on storage.objects';
  execute $policy$
    create policy realtor_reels_storage_select on storage.objects
      for select to authenticated
      using (
        bucket_id = 'realtor-reels'
        and public.acq_can_read(public.storage_agent_id(name))
      )
  $policy$;
  execute 'drop policy if exists realtor_reels_storage_insert on storage.objects';
  execute $policy$
    create policy realtor_reels_storage_insert on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'realtor-reels'
        and public.acq_can_edit(public.storage_agent_id(name))
      )
  $policy$;
  execute 'drop policy if exists realtor_reels_storage_update on storage.objects';
  execute $policy$
    create policy realtor_reels_storage_update on storage.objects
      for update to authenticated
      using (
        bucket_id = 'realtor-reels'
        and public.acq_can_edit(public.storage_agent_id(name))
      )
      with check (
        bucket_id = 'realtor-reels'
        and public.acq_can_edit(public.storage_agent_id(name))
      )
  $policy$;
exception when undefined_table then
  raise notice 'storage.objects is missing. Create the private realtor-reels bucket before uploading renders.';
end
$storage$;
