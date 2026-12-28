# Realtor Trial Reel renderer

Polls `realtor_reel_jobs` in `scripted` or `rendering`, synthesizes xAI TTS (`rex`), burns captions, renders a 1080x1920 Remotion MP4, and uploads it to the private `realtor-reels` bucket. A client can also attach a finished `.mp4` or `.mov` from the Reels panel, which moves the job to `rendered` without this worker.

## Environment

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `XAI_API_KEY` for `POST https://api.x.ai/v1/tts`
- `OPENAI_API_KEY` optional, used for Whisper word timestamps
- `REALTOR_REELS_POLL_MS` optional, default `15000`

## Run

```bash
docker build -f workers/realtor-reels-renderer/Dockerfile -t realtor-reels-renderer .
docker run --env-file .env realtor-reels-renderer
```
