# Leads sheet and Meta tracking

Each lead and booking is copied to the `Leads` tab of the marketing sheet as well as the CRM. Rows are matched by lead ID, so retries and rebookings update the same row. The sales team's columns (Q to S) are never overwritten.

## 1. Google Sheet

1. Open the sheet, then **Extensions > Apps Script**. Replace the default code with `Code.gs`.
2. Select `setup` in the editor toolbar, click **Run** and allow access. This creates the secret, shown as `LEADS_SHEET_SECRET` under **Project Settings > Script properties**.
3. **Deploy > New deployment > Web app**. Execute as: **Me**. Who has access: **Anyone**. The secret is what blocks other callers, so treat it like a password.
4. Copy the URL ending in `/exec`.

After editing `Code.gs`, use **Manage deployments > Edit > New version**. The URL stays the same.

## 2. Server `.env` on the VPS

```
LEADS_SHEET_WEBHOOK_URL=<the /exec URL>
LEADS_SHEET_SECRET=<same value as the script property>
META_PIXEL_ID=<dataset ID from Events Manager>
META_CAPI_TOKEN=<Events Manager > dataset > Settings > Conversions API > Generate access token>
```

Then run `pnpm install --frozen-lockfile && pnpm build` and restart the app. A restart without a build does not turn the pixel on, because the page is built with the ID.

## 3. Retry schedule

The app sends jobs right after each lead or booking. Failed jobs are retried only by the outbox endpoint. `vercel.json` schedules it on Vercel only, so a VPS needs a cron entry that runs every minute:

```
* * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://getcrm.bizgenix.ai/api/cron/outbox >/dev/null
```

Define `CRON_SECRET` at the top of the crontab with the value from `.env`.

## 4. Events

| Site event                           | Meta event | Sent by                           |
| ------------------------------------ | ---------- | --------------------------------- |
| Page load after cookies are accepted | PageView   | Browser                           |
| `generate_lead`                      | Lead       | Browser                           |
| `demo_booking_confirmed`             | Schedule   | Browser and server, same event ID |

Nothing is sent to Meta before the visitor accepts cookies. Do not also add a Meta Pixel tag in GTM, or events are counted twice.

## 5. Test

1. Set `META_TEST_EVENT_CODE` from Events Manager > Test events.
2. Open the site with `?utm_source=meta&utm_campaign=test`, accept cookies and book a demo.
3. Check one row in the sheet, and one PageView, Lead and Schedule in Test events, with Schedule shown as deduplicated.
4. Remove the test code, delete the test row and cancel the booking.
