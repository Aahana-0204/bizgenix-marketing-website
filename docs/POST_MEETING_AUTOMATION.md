# Post-meeting automation

The existing MongoDB database, admin authentication, Resend provider, and leased outbox remain the source of truth and delivery path. No new external accounts or webhook registrations are created by installing this code.

## Verified Fathom contract

Reviewed against Fathom's current official documentation on 12 December 2026, before implementation:

- The documented notification is **New meeting content ready**, operation `newMeeting`. The body is the meeting object, not an event envelope. Its `recording_id` identifies the API recording; a Fathom call URL ID is a different identifier. [Payload schema](https://developers.fathom.ai/api-reference/webhook-payloads/new-meeting-content-ready), [ID distinction and delivery semantics](https://developers.fathom.ai/faq).
- `meeting_url` supplies the original join URL. The published schema does not provide a Google calendar event ID. Automatic matching uses the Google Meet code and an overlapping scheduled interval. Zero or multiple candidates are retained for admin reconciliation. The admin can explicitly link by an existing app Meeting or its known Google event ID. Unknown payload fields are never treated as an undocumented calendar ID. [Payload schema](https://developers.fathom.ai/api-reference/webhook-payloads/new-meeting-content-ready).
- Verify `webhook-id`, `webhook-timestamp`, and `webhook-signature` against the raw body. The app implements the documented `whsec_` decoding, HMAC-SHA256 and constant-time comparison, with a five-minute replay tolerance. [Verification](https://developers.fathom.ai/webhooks).
- Transcript retrieval uses `GET https://api.fathom.ai/external/v1/recordings/{recording_id}/transcript` with `X-Api-Key`, without `destination_url`. Speaker names, relative timestamps, and text are preserved. [Transcript endpoint](https://developers.fathom.ai/api-reference/recordings/get-transcript).
- Fathom can retry a delivery with the same `webhook-id`. It does not publish a retry schedule and does not send another content-ready notification when content is edited later. [Webhook FAQ](https://developers.fathom.ai/faq).

The application validates the identity, join URL, schedule/recording times and transcript fields it consumes, while retaining additional provider metadata in the recording record. It does not assume every optional content field is present.

## Configuration

| Variable                       | Purpose                                                                |
| ------------------------------ | ---------------------------------------------------------------------- |
| `FATHOM_API_KEY`               | Per-user API key with access to the hosts' recordings.                 |
| `FATHOM_WEBHOOK_SECRET`        | The `whsec_...` signing secret for this destination.                   |
| `LLM_PROVIDER`                 | `openai`, `openai-compatible`, or `anthropic`.                         |
| `LLM_API_KEY`                  | Provider API key; server-side only.                                    |
| `LLM_MODEL`                    | Explicit provider model identifier; no model is silently selected.     |
| `LLM_BASE_URL`                 | Optional API root including `/v1`, for a compatible/custom deployment. |
| `LLM_API_VERSION`              | Anthropic API version; default `2026-10-21`.                           |
| `RESEND_API_KEY`, `EMAIL_FROM` | Existing email provider configuration and verified sender.             |
| `CRON_SECRET`                  | Existing worker endpoint authorization.                                |

Restart the server after changing environment configuration. Host schedules, prompts and email templates are stored in MongoDB and take effect without a redeploy.

1. In Fathom User Settings → API Access, generate a key that can access the recordings. Hosts must record with Fathom and share recordings with that user as needed. This integration does not install a recorder or cause Fathom to join calls.
2. Register the deployed HTTPS destination `/api/webhooks/fathom` in Fathom, choosing the recording scopes appropriate for your account and preferably enabling `include_transcript`. Store the returned signing secret in `FATHOM_WEBHOOK_SECRET`. Do not send production webhooks to localhost. [Registration](https://developers.fathom.ai/api-reference/webhooks/create-a-webhook).
3. Configure the LLM key/model. The OpenAI adapter requests strict JSON Schema output; the compatible adapter requests JSON-object output; the Anthropic adapter requests a single return-only analysis tool. Every response is validated locally. [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [Claude Messages](https://platform.claude.com/docs/en/api/messages/create).
4. Review **Admin → Prompts** and **Admin → Settings** before enabling the existing cron schedule. The initial system prompt includes budget, urgency, decision maker and fit. Settings shows configuration presence, not provider credentials.
5. Run the authenticated `/api/cron/outbox` endpoint every minute. Webhooks acknowledge durable storage quickly; the worker performs matching, transcript fetching, email and analysis. For a long-running local server, enable the local worker described below. Hosted deployments still require an external scheduler.

## Automatic processing on localhost and hosted deployments

On this computer, set `LOCAL_OUTBOX_WORKER=true` and restart the Next server. With MongoDB, `CRON_SECRET` and a loopback `NEXT_PUBLIC_SITE_URL` configured, the server starts its first authenticated outbox run after five seconds and checks every minute. Slow runs do not overlap. The worker starts again on subsequent server starts; no browser tab or manual button is needed. The computer must stay awake and the Next server must keep running. Stopping the server stops processing; the next start catches up eligible ended meetings.

Leave `LOCAL_OUTBOX_WORKER=false` on hosted/serverless deployments. Vercel ignores the local worker flag; use the existing one-minute `vercel.json` schedule with a supporting hosting plan, or an external scheduler calling the authenticated endpoint. Never rely on an in-process timer for serverless execution.

Each cron also reconciles Fathom's documented [List meetings API](https://developers.fathom.ai/api-reference/meetings/list-meetings), using `X-Api-Key`, `created_after` and `cursor`. This recovers recordings when a webhook is missed or localhost cannot receive one. One page is fetched per minute, with a Mongo lease and persisted pagination cursor; each scan covers recordings created in the last 30 days. Older recordings require manual import. Transcript fetching and matching use the same existing pipeline. API imports never create a signed-webhook receipt. An API import and a later webhook share one ingest-job key, preventing duplicate analyses and thank-you jobs. Provider listing failures are recorded and do not stop the existing email/analysis outbox.

Thank-you scheduling is independent of Fathom: an eligible scheduled end queues the email even while a recording is processing. The recipient is the client's booking Work email. A provider rejection remains visible on the meeting, with safe retries; an unverified Resend sender domain must be fixed before delivery can succeed. Re-running the cron does not re-analyze a successful recording or resend an accepted email. Use the explicit admin **Re-run analysis** action to create a new analysis version/history entry.

## State, matching and delivery

The cron marks ended confirmed meetings completed. A matched content-ready recording can also establish completion. Transcript ingestion advances completed meetings to transcribed; a successful validated analysis advances them to analyzed. Cancelled, failed and soft-deleted meetings are excluded from ingestion and analysis.

`FathomEvent` retains each delivery ID and body hash. A transaction commits the receipt, recording and unique ingest job together. Duplicate event IDs do not produce another job. Conflicting content under an existing ID is rejected. Recording IDs, not delivery IDs, deduplicate repeated notifications about the same recording.

`FathomRecording` retains unmatched and failed recordings. **Admin → Recordings** can retry processing or explicitly link a recording. Automated matching never falls back to a person's name, company or title. Linking is audited with the administrator ID.

Thank-you scheduling is independent of transcript/LLM availability. The once-per-meeting job has a stable idempotency key and writes `thankYouSentAt` only after Resend accepts it. The first attempt freezes the recipient, sender and rendered template; retries reuse the identical request even if Settings changes. Resend's key retention is 24 hours. After 23 hours with an unverified outcome, automatic sending stops and the meeting shows **needs review**. Verify the provider outcome before any manual follow-up; the app cannot promise exactly-once delivery beyond the provider's retention window. [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).

The end-time scheduler also picks up existing eligible ended meetings that lack a thank-you job. Configure and review the database before running a worker against historical records. Sending based on the scheduled end time does not establish whether a person attended.

Email Settings accepts plain-text subject/body with `{{name}}`, `{{company}}`, `{{host}}`, and `{{date}}`. Unknown placeholders are rejected. Existing failed email jobs can be retried from the meeting detail, except deliveries requiring provider review.

## Prompts, analyses and history

Empty-capture finalization runs on the next scheduled outbox retry after the grace period; the existing exponential backoff may delay it further.

A successfully retrieved empty transcript waits until 15 minutes after the reported recording end before it is treated as an empty capture. Missing/null content, API failures and invalid payloads remain retryable or explicit failures; they are never guessed to be a no-show. After the grace period, an empty capture is stored as an empty transcript and receives a local `unclear` result, score 0, with an insufficient-evidence reason. Fewer than five spoken words are handled the same way. Speaker labels and timestamps are excluded from that count. The result records provider `local` and model `insufficient-transcript-policy`; the LLM is not called. A later non-empty transcript may replace an empty capture and queue a new analysis while preserving earlier history.

Analysis has a separate `analysisStatus` (`not_started`, `queued`, `processing`, `analyzed`, `analysis_failed`) and `analysisError`; a failed analysis never overwrites the booking lifecycle or deletes the transcript. The latest failed run is shown prominently with a Re-run action. Older runs cannot overwrite a newer run's state. Meetings can be filtered by the current verdict or `unanalyzed`; matching and counts are applied before pagination, so historical analyses do not influence the filter.

Publishing a prompt creates a new document/version. Previous text is immutable; one version is active. A transaction and counter serialize concurrent publications. Using an old version as a draft creates another version when published.

Each analysis run snapshots the active prompt's text/version and the transcript/hash. The provider/model used are recorded when the worker runs. The required result is `{verdict, score, reasons, summary, nextStep}`. Verdict is `interested`, `not_interested`, or `unclear`; score is numeric from 0 to 100. Types, bounds, required fields and unexpected properties are checked. Invalid JSON/schema output gets one repair attempt; two invalid results fail the run without inventing a verdict. Transport errors use the existing job retry policy.

Re-running uses the currently active prompt and preserves earlier runs and successful analyses. The latest successful revision supplies the table badge and dashboard counts; a slower older run cannot overwrite it. Dashboard counts are based on each Meeting once, filtered by its scheduled start date in IST. Failed runs and email outcomes remain visible in the detail view.

Transcripts are treated as untrusted quoted conversation. The analysis adapter cannot execute tools, send mail, update calendar events, or perform actions requested inside a transcript. Oversized content is rejected explicitly rather than silently truncated. Transcripts and raw model responses are omitted from table/list payloads and exposed only through authenticated detail/history paths as appropriate.

## Verification

`pnpm test:post-meeting` runs signature/JSON/provider contract tests and replica-set tests for concurrent webhook receipt, ambiguous matching, manual linking, independent thank-you scheduling, lost email responses, prompt publication, invalid JSON retry limits, history preservation, and out-of-order analysis completion. Provider calls use synthetic fixtures/mocks.

After `pnpm build`, `pnpm test:admin:browser` exercises the protected pages, prompt publishing, template editing, transcript/history display, rerun queueing, unmatched recording controls and signed webhook routing on desktop and mobile. Browser tests start a disposable replica set and do not send real emails or invoke an LLM.

Manual acceptance: finish a real Fathom-recorded demo, confirm the webhook receipt, correct match, completed/transcribed/analyzed statuses, one thank-you email, and one valid analysis. Deliver the same event again and verify no extra email or analysis. Publish a new prompt and re-run; verify both versions remain in history and dashboard counts still represent one meeting.
