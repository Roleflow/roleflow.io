# Realtor/LO Trial Reels

Post-onboarding automation for `realtor_lo` workspaces. Apply after the Phase 2 realtor module migration.

## Apply

1. Apply `supabase/migrations/20261227120000_realtor_lo_module.sql` if it is not already applied.
2. Apply `supabase/migrations/20261228140000_realtor_trial_reels.sql`. This timestamp does not collide with `20261227120000`.
3. Deploy `realtor-reels`, `realtor-reels-tick`, `ig-connect-start`, and `ig-connect-finish`.
4. Apply `supabase/migrations/20261228210000_realtor_reels_scripted_render.sql`.
5. Run the renderer in `workers/realtor-reels-renderer/`, or upload a finished `.mp4` / `.mov` from the Reels panel once a job is `scripted`.

## Environment

| Name | Where | Purpose |
| --- | --- | --- |
| `ZERNIO_API_KEY` | Edge Functions | Existing Instagram connect key. Also used by the v2 Trial Reel publisher. |
| `REALTOR_REEL_SCRAPER_URL` | `realtor-reels-tick` | Optional competitor/Reel discovery provider. |
| `SUPABASE_URL` | Renderer | Project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Renderer | Claim jobs and upload MP4s. |
| `XAI_API_KEY` | Renderer | Human-voice TTS (`rex`, `es-MX` or `en-US`). |
| `OPENAI_API_KEY` | Renderer | Optional Whisper word timestamps. |

## Product rules

- Accounts under 200 followers are stored as `ineligible_under_200_followers`. They do not get Trial Reels and do not fall back to regular public Reels.
- A queued job is scripted for the workspace county, city, and high-ticket business type. Any US county or city gets bilingual copy without a scraper URL. Maricopa County keeps its verified Home in Five facts.
- A `scripted` job stays there until a client or operator uploads an `.mp4` or `.mov`, or pastes an https video link. That moves it to `rendered`.
- Autopilot schedules a rendered Reel on the next tick. Approve-first waits for an approval on that Reel. Accounts under 200 followers stay ineligible.
- Onboarding can be saved more than once. `realtor_reels_enqueue_pipeline` is idempotent while a job is already open.
- One new Reel is queued every 3 days for qualified, billed, connected workspaces.
- Peak hour uses best-time analytics when at least 8 posts exist, otherwise 12:00 local time.
- Publishing uses `POST https://api.zernio.com/v2/posts` with `trialParams.graduationStrategy = SS_PERFORMANCE`. The v1 DM/comment client is unchanged.
- Each script writes `geoHandoff` FAQ rows that `geo/geo-reel-adapter.js` can consume after Phase 4 is applied.

## Client flow

`/account/realtor-onboarding/` now asks for county, state, and timezone, then offers Connect Instagram. `#reels` shows eligibility, competitors, mined Reels, and the job timeline.
