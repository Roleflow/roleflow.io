-- Pause the AI on a thread when a person replies from Instagram.
-- Version 20261229103000. Additive and idempotent.
-- Default false so existing workspaces keep the current handoff behavior
-- until the setting is turned on. Does not drop tables or rewrite rows.
-- NOT APPLIED by this pull request.

alter table public.acq_settings
  add column if not exists pause_on_manual_ig_reply boolean not null default false;

comment on column public.acq_settings.pause_on_manual_ig_reply is
  'When true, a manual Instagram reply locks that thread for a person. Default false.';
