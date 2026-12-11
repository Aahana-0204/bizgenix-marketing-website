# Direct Google Calendar booking

Guests choose a host and an open time, enter their contact details, select a demo topic, and confirm their appointment. Connected hosts use Google Calendar. Hosts without a connection use website availability and send invitations manually.

Configured rules are **30-minute** appointments, Monday–Friday, 10:30 AM–6:00 PM **India Standard Time**, with 10-minute buffers, two hours’ notice, and a 30-day booking horizon. When a host has open slots, the time picker shows the day’s schedule and disables busy, held, and elapsed times. When the host has no bookable times, the panel shows **Unavailable**. The app starts on the next date that has candidate times and checks connected hosts’ primary calendars.

## 1. Supply Google and database credentials

1. In [Google Cloud Console](https://console.cloud.google.com/), select/create the company project and enable **Google Calendar API**.
2. Configure the OAuth consent screen for your hosts’ accounts. Internal apps support accounts in the Google Cloud organization. Hosts using personal Gmail accounts need an External app. For an External app in Testing, add each host under **Audience → Test users**. Calendar permissions may require Google verification for an external production application.
3. Create an OAuth client of type **Web application**. Register these exact redirect URIs for the environments you use:
   - Local (`npm run dev`): `http://localhost:7005/api/calendar/google/callback`
   - Production: `https://getcrm.bizgenix.ai/api/calendar/google/callback` (replace the hostname if deployment differs).
4. In the ignored `.env.local`, enter `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DATABASE_URL` and `DIRECT_URL`. Keep `NEXT_PUBLIC_SITE_URL` equal to the actual app URL. Supply the same settings through the hosting provider's environment manager for deployment. Do not put tokens, client secrets or setup keys in public environment variables or Git.
5. Keep `SCHEDULING_PROVIDER=google` in the deployment environment. Set `GOOGLE_CALENDAR_HOST_EMAILS` to a comma-separated list of the approved Google accounts. The list starts with Khushi and Pranesh by default. Each host needs permission to create Google Meet conferences.
6. If the keys are missing, generate **three separate** random values for the token encryption key, calendar setup key, and cron secret:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Store them as `GOOGLE_CALENDAR_TOKEN_KEY`, `GOOGLE_CALENDAR_SETUP_SECRET` and `CRON_SECRET`. Keep the encryption key stable and backed up with the encrypted database. Changing it requires reconnecting every host.

7. Apply the checked-in migrations and generate Prisma Client after configuring the database:

   ```powershell
   node --env-file=.env.local node_modules/prisma/build/index.js migrate deploy
   node --env-file=.env.local node_modules/prisma/build/index.js generate
   ```

## 2. Connect each host once

1. Start the application and visit `/calendar/setup`.
2. Enter the value of `GOOGLE_CALENDAR_SETUP_SECRET` in **Calendar setup key**. This key is used only to unlock setup; it is never placed in a URL or persisted by the setup page.
3. Select **Connect Google** beside your email, sign into that Google account, and grant both requested calendar permissions. The callback checks that the Google-verified email matches the selected host.
4. Repeat for each approved host. When testing with `http://localhost:7005`, connect from the PC running the app. For hosts connecting from their own devices, use one shared HTTPS site. Set `NEXT_PUBLIC_SITE_URL` on that instance to its HTTPS address and register the exact `/api/calendar/google/callback` URL with the Google OAuth client. Each host should open that same site's `/calendar/setup`. Share the setup key through your organization's secure channel.
5. A host with no Google connection or a rejected authorization grant offers the standard hours, less any website reservations and active holds. A connected host also excludes Google Calendar busy times. If a connected calendar check fails for another reason, the panel shows **Unavailable** for that host.
6. If a host stops offering slots, look for `GOOGLE_REFRESH_RECONNECT`, `GOOGLE_REFRESH_FAILED` or `GOOGLE_CALENDAR_HOST_CHECK_FAILED` in server logs. The one-based `hostIndex` maps to the order in `GOOGLE_CALENDAR_HOST_EMAILS`. For a rejected grant, have that host repeat the connection steps above. For other failures, check OAuth client configuration, the stable token-encryption key, Google API availability and the host’s calendar permissions before asking the host to reconnect.

OAuth uses signed state tied to an HttpOnly browser cookie, a 10-minute expiry, and PKCE. Refresh tokens are encrypted using AES-256-GCM before database storage and used only on the server. Google access is limited to the configured hosts' primary calendars in application code. Requested scopes are `openid`, `email`, `calendar.events` and `calendar.freebusy`.

## 3. Booking behavior

- Selecting a time puts a five-minute hold on the slot and opens the details step. Other visitors cannot select the same host and time or overlap the host’s booking buffer while the hold is active.
- Going back or closing the dialog releases the hold. Expired holds become available again automatically. If a time is taken or Google Calendar gains a conflict during checkout, the visitor can choose another time and keep their entered details.
- For same-day requests made before noon, available appointments start at noon IST. The 1:30–2:30 pm IST lunch break applies on every booking day. Other requests use the configured notice period. The server checks the selected host's Google free/busy schedule and rechecks it before inserting the event.
- Each host can take up to six demos per date in IST. Active holds and pending bookings reserve space toward that host’s limit. Releasing a hold or letting it expire opens capacity again.
- The booking picker requests free/busy for connected host calendars on the selected date. It selects a host with open times and prefers a connected host when both options have openings.
- **Each host has independent slot capacity.** Booking a time with Pranesh blocks overlapping times on Pranesh's calendar, but does not block Khushi if her calendar is free. The visitor's event and calendar invitation are created only on the selected host's calendar. A PostgreSQL advisory lock serializes reservation checks across app instances, and a processing lease prevents simultaneous insert attempts for the same reservation.
- One event is created on the selected host’s calendar with the chosen topic in its title and description. Once Google returns a Meet link, the app includes the URL in the event description, adds the visitor as the attendee, and asks Google to email the invitation with `sendUpdates=all`. Invite delivery and automatic appearance on the attendee’s calendar depend on Google’s settings and attendee acceptance.
- With a disconnected host, confirmation reserves the time in the website database and tells the guest to expect a separate invitation. Meetings outside the website can overlap these slots. The reservation continues to count against availability if the host later connects Google Calendar.
- Confirmation is shown when the database stores the booking. Google bookings also wait for a confirmed calendar event. During local development without a booking database, the site labels its sample schedule as a preview and lets you open the details form. Booking submission is disabled in that preview.
- Retries use the same stored Google event ID. After an ambiguous timeout, the selected time stays locked in the UI and retry first looks up that event. The scheduled `/api/cron/outbox` job also attempts recovery of abandoned pending requests before delivering CRM/notification jobs.
- Host calendar edits can race with API checks: Google event insertion does not provide an atomic "create only if free" operation. Website reservations prevent competing website requests from booking overlapping time on the same host, while the final free/busy check reduces conflicts with outside calendar changes.
- The outbox sends separate Resend emails to the client and the selected host, and also notifies the qualifier when configured. Set `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender in the environment where the app runs. Client confirmations include the appointment time and Meet link when available. For manual bookings, the confirmation says the calendar invitation will follow separately.
- Initial booking status, assigned owner, CRM jobs, email jobs and consented conversion jobs are persisted. Google sends the calendar invitation for connected bookings. The existing `calBookingUid` database column is retained for CRM compatibility; Google IDs use the `google:` prefix and `provider=google`.

## 4. Demo calendar admin

Open `/admin/calendar` and unlock it with `BOOKING_ADMIN_SECRET`. Set a random value of at least 32 characters in the server environment. When this setting is empty, the app can derive a separate admin key from a `CRON_SECRET` of at least 32 characters. For local development, this command prints the key that the app expects:

```powershell
node -e "require('@next/env').loadEnvConfig(process.cwd(), true, {info(){}, error(){}}); const cron = process.env.CRON_SECRET; if (!process.env.BOOKING_ADMIN_SECRET && (!cron || cron.length < 32)) throw new Error('Set BOOKING_ADMIN_SECRET first'); console.log(process.env.BOOKING_ADMIN_SECRET || require('node:crypto').createHmac('sha256', cron).update('bizgenix-booking-admin').digest('hex'))"
```

Give the booking admin key to staff authorized to see guest contact details. Choose a host and date to see bookings and open times in IST. Dates with bookings are marked in the month view. For a manual booking, create a Google Calendar event with a Meet link on the selected host's calendar, invite the guest using the listed email address, and then select **Mark invitation sent**. This also applies to existing manual bookings after the host connects their calendar.

To move an upcoming manual booking, select **Reschedule**, choose an open slot on the same or another host, and confirm. The website releases the original slot and reserves the new one in the same database transaction. Update the guest’s invitation manually, then mark it as sent again.

Google-created bookings appear in the same view and link to the Google event when available. Google event edits require reconciliation with the website reservation before the original website slot can reopen.

## 5. Changes and operational limits

Ask guests to contact the organizer through their invitation to change/cancel an appointment. New availability reads Google free/busy and the application's pending/confirmed reservations for the selected host. Confirmed reservations remain blocked on that host rather than expiring after a propagation interval. Automatic synchronization of later Google cancellations/reschedules into CRM and existing booking records is **not implemented**; cancelling only in Google therefore does not automatically reopen the website slot. The stored reservation must be reconciled before reopening. Legacy Cal.com webhook handling is retained only for previously configured Cal.com flows.

Pending requests are intentionally not blindly expired after a timeout: Google may already have accepted them. Keep the cron configured to recover those requests and remove expired slot holds. Investigate persistent pending reservations with the host before marking them failed, so a real calendar event is not duplicated. Do not log Google authorization codes, access tokens or refresh tokens.

## 6. Verify with the actual hosts

1. Put a busy event on one host's primary calendar: the time should remain available if the other host is free. Make both busy: it must disappear.
2. Create a staging booking with a test attendee address you control for each connected host. Check that the selected host sees the event on their calendar and receives a staff email. Check that the visitor receives both the Resend confirmation and the Google invitation, with the selected topic and a working Meet link.
3. Test buffers, weekends, Indian local-date boundaries, concurrent requests for the same host and time (only one may succeed), the same time on each host independently, revocation/reconnection, and a timeout followed by retry.
4. Confirm database, notifications, outbox/CRM mapping and cron recovery. Configure the existing production prerequisites in `.env.example` before deploying.

Automated unit tests mock Google API responses. The PostgreSQL concurrency/recovery integration test uses **only** `TEST_DATABASE_URL` and does not call Google or send invitations. A configured, migrated disposable PostgreSQL database is required to run it:

```powershell
node node_modules/vitest/vitest.mjs run --config vitest.integration.config.mts
```

References: [OAuth web-server authorization](https://developers.google.com/identity/protocols/oauth2/web-server), [Free/busy API](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query), [Create events and attendee invitations](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert).
