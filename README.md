# Bizgenix AI CRM campaign landing page

Post-meeting recording ingestion, thank-you delivery, versioned analysis prompts and admin insights are documented in [Post-meeting automation](docs/POST_MEETING_AUTOMATION.md). Review the Fathom contract and provider configuration there before running the worker against live meetings.

## Admin workspace (MongoDB)

Open `/admin` to manage hosts, meetings and leads. The panel follows the site's Inter typography, green palette and Radix dialogs. All displayed appointment times use IST; MongoDB stores UTC timestamps.

With `MONGODB_URI` set, website lead capture, availability, bookings, admin operations and queued delivery use MongoDB. PostgreSQL is retained only for legacy installations and historical data; no existing records are automatically migrated. Use `SCHEDULING_PROVIDER=google` for the MongoDB backend.

Required configuration:

| Variable                                    | Purpose                                                                                               |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`                               | Atlas or replica-set URI including the application database name. Standalone MongoDB is rejected.     |
| `ADMIN_JWT_SECRET`                          | Independent random secret, at least 32 characters; signs eight-hour admin sessions.                   |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`             | Used only by `pnpm admin:create`; password must be at least 12 characters and at most 72 UTF-8 bytes. |
| `SALES_EMAIL`                               | The single Google account organizing meetings.                                                        |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`  | Google OAuth web-client credentials.                                                                  |
| `GOOGLE_REDIRECT_URI`                       | Exact registered callback, e.g. `http://localhost:7005/auth/google/callback`.                         |
| `GOOGLE_CALENDAR_TOKEN_KEY`                 | 32 random bytes encoded as 64 hex characters, used for refresh-token encryption.                      |
| `NEXT_PUBLIC_SITE_URL`                      | Actual website origin, including the development port.                                                |
| `CRON_SECRET`                               | Stable booking capability secret and authorization for the outbox/recovery cron.                      |
| `KHUSHI_EMAIL`, `PRANESH_EMAIL`             | Optional host seed emails; defaults are the existing Bizgenix addresses.                              |
| `KHUSHI_CALENDAR_ID`, `PRANESH_CALENDAR_ID` | Optional calendar IDs; default to their respective host email.                                        |

Keep existing CRM, Resend, routing and rate-limit configuration for background delivery. Do not put secrets in `NEXT_PUBLIC_*` variables. Generate the JWT secret and encryption key independently with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.

1. Configure the server variables in your ignored `.env.local` or deployment environment.
2. Run `pnpm db:seed` to add Khushi and Pranesh without overwriting existing host settings.
3. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then run `pnpm admin:create`. Remove `ADMIN_PASSWORD` afterward. Re-running this command resets that account's password and revokes its existing sessions; no default admin password exists.
4. Sign in at `/admin/login`. Use **Connect Google** to authorize the sales account with Calendar Events and Free/Busy permissions. Account identity is verified; authorizing a host account instead is rejected.
5. Share each host calendar with the sales account. Free/busy access is required; safe rescheduling additionally needs event details so the current appointment can be excluded by its iCalUID without hiding other busy events. Use **Test access** on each host.
6. Schedule the existing authenticated `/api/cron/outbox` endpoint. It claims Mongo jobs atomically with five-minute leases and recovers one pending calendar operation per run.

In **Admin → Hosts → Add host/Edit**, enter the engineer's name and email, then paste either their Calendar ID or a Google Calendar embed link. The form shows the sales email and sharing instructions. **Test calendar access** checks the entered calendar before a host is saved. Adding an active host, changing an active host's calendar, or reactivating a host also performs a fresh server-side free/busy check. If sharing is pending, leave **Active host** unchecked to save the details for later. Calendar access uses the sales account's OAuth connection; the engineer shares their calendar with that account in Google Calendar.

**Delete** removes the host from booking and the default host list while keeping their record, existing meetings, and Google events intact. Use **Show deleted hosts → Restore** to bring them back as inactive, then edit and activate after verifying access. Deleted email/calendar identities remain reserved so old meetings retain the correct host; restore an existing host instead of adding a duplicate. Pending calendar operations must finish before editing, deleting or restoring their host. Historical meetings remain filterable by deleted hosts.

All `/api/admin/*` actions except the login action require a valid JWT and an active Mongo admin account. Mutation endpoints also validate the request origin. Cookies are httpOnly, SameSite=Lax and Secure in production. Login attempts are rate limited in MongoDB. There is no public account registration.

The login page supports showing/hiding the password and **Remember me on this device**. Checked preserves the existing eight-hour persistent cookie; unchecked creates a browser-session cookie. Both JWTs expire after eight hours. **Forgot password?** shows guidance to contact the workspace administrator; password resets continue to use the existing admin account management process.

Host edits are read on every availability request. Working days, hours, breaks, 30/60-minute duration, notice, horizon, buffer and optional UTC time-off ranges are enforced server-side. Google free/busy is cached for 45 seconds and checked fresh for writes. Missing/error calendar data fails closed with `CALENDAR_NOT_SHARED`; revoked tokens produce `CALENDAR_NOT_CONNECTED`, temporary failures `GOOGLE_UNAVAILABLE`, and quotas `RATE_LIMITED`.

Meeting creation uses a deterministic Google event ID and creates a Meet conference. Rescheduling and host/notes edits PATCH the existing event and send attendee updates. Cancellation marks the existing event cancelled; deletion removes it and soft deletes the Mongo record. Host-scoped transaction writes prevent overlap races; the partial unique index also rejects identical active starts. Durable mutation records hold the old and target slots during timeouts. Retry the saved operation in the detail drawer instead of creating another appointment. Recovery does not automatically expire ambiguous holds. Lead updates and delivery jobs commit with the final meeting state.

### Manual admin test checklist

- Unauthenticated requests to hosts, leads, meetings, availability, Google status and unknown admin API paths return 401. Cross-origin mutations return 403.
- Sign in with the wrong password, then the correct password. Confirm the session cookie is httpOnly; sign out and verify API access is revoked.
- Add/edit/deactivate a host. Change duration, hours, breaks and time off; verify new slot results immediately.
- Test an unshared calendar: the exact Google reason is shown and that host offers no slots. A different accessible host can still offer slots.
- Book two meetings at the same time with two different hosts: both succeed. Submit simultaneous requests for one host: only one succeeds. Verify overlapping different starts and buffer conflicts are also rejected.
- Check the sales account is the organizer, client and host are attendees, Meet link exists, and the lead is Booked with the correct host.
- Reschedule and change host: Google event ID and Meet link remain unchanged; attendee updates are requested. Verify the old slot becomes available only after success.
- Cancel and delete: verify the Google change, lead status and released slot; deleted meetings disappear from the list while their Mongo record retains `deletedAt`.
- Simulate a lost Google response. Verify pending holds survive, then retry from the drawer; only one event exists.
- Revoke the Google token: verify the reconnect banner. Reconnect the sales account and verify access again.
- Search/filter meetings and leads; follow a lead's meeting link into the detail drawer.

Automated validation: `pnpm test:mongodb`, `pnpm test:admin`, and `pnpm build` followed by `pnpm test:admin:browser`. Database tests and browser tests start disposable replica-set MongoDB instances and never use `MONGODB_URI` from your environment. Google is mocked in lifecycle tests; browser tests do not send invitations. The first run downloads a MongoDB binary; browser tests require `pnpm exec playwright install chromium`.

The `/api/calendar/google/connect`, `/api/calendar/google/callback` and `/calendar/setup` routes are **legacy per-host OAuth setup**. MongoDB availability and booking never use their tokens. Use `/auth/google/connect` and `/auth/google/callback` for the sales account.

Next.js App Router, strict TypeScript and a mobile-first Bizgenix landing page. Includes approved content, accessible Radix navigation/dialogs/FAQ/selects, MongoDB lead capture and demo administration, a delivery outbox and consent-aware marketing tracking. PostgreSQL and Cal.com adapters remain for legacy installations.

MongoDB booking uses a single sales-account Google connection and shared host calendars. Manage per-host 30- or 60-minute appointments in `/admin/hosts`; follow the configuration above. The [per-host Google Calendar setup](docs/GOOGLE_CALENDAR_SETUP.md) and Cal.com adapter are legacy PostgreSQL workflows.

## Run

Use Node.js 24 and pnpm 10.34.7. On Windows, use `pnpm.cmd` if PowerShell blocks script shims.

```powershell
pnpm install
Copy-Item .env.example .env.local
pnpm dev
```

Without a database, forms use an explicit server-session preview store and do not send CRM/email notifications or invent bookings. Configure real providers using [SETUP_GUIDE.md](SETUP_GUIDE.md). Full production mode refuses missing required settings and the absent official SVG. The generic CRM HTTP adapter must be verified against the real contract.

## Commands

| Command                      | Purpose                                               |
| ---------------------------- | ----------------------------------------------------- |
| pnpm dev / build / start     | Develop, compile, serve production build              |
| pnpm lint / typecheck / test | ESLint, strict types, unit and CRM contract tests     |
| pnpm test:integration        | Replica-set MongoDB tests and legacy PostgreSQL tests |
| pnpm test:e2e                | Chromium desktop/mobile flows and axe accessibility   |
| pnpm format / format:check   | Format / validate source formatting                   |
| pnpm db:generate             | Generate Prisma client                                |
| pnpm db:migrate / db:deploy  | Development / deployment migrations                   |
| pnpm db:seed / db:studio     | Seed Mongo hosts / browse legacy PostgreSQL records   |

## Architecture

```mermaid
flowchart LR
  UI[Landing page and forms] --> API[Route handlers]
  API --> Application[Use cases]
  Application --> Ports[Domain ports]
  Composition[Composition root] --> Application
  Composition --> Adapters[Prisma / CRM / Upstash / Resend / CAPI]
  Adapters --> Ports
  Cal[Signed Cal webhook] --> API
  Adapters --> DB[(MongoDB and leased outbox)]
```

[Architecture](docs/ARCHITECTURE.md), [tracking QA](docs/TRACKING_QA.md), [verification](docs/verification.md).

## Conventions and release

Booking failures before a Calendar write are recorded as `failed` and do not hold a slot. An explicit rejected write can also release its slot when there was no earlier uncertain write. Timeouts and ambiguous Google 5xx responses retain the durable pending operation: an immediate missing-event lookup cannot rule out a delayed commit. The API returns `bookingPending` so the popup allows changing a known failed attempt, or retries the saved operation when its outcome is uncertain. Reconnect errors never clear an unresolved hold. Recovery verifies the deterministic Google event ID; older operations without a write marker are conservatively treated as uncertain.

Lead capture identifies a lead by normalized email; changing the phone updates that lead. Existing email-and-phone identities are reused on the next submission without deleting records or meeting references. Historical duplicates are preserved for a separately reviewed consolidation rather than automatically merged.

Approved copy and feature flags live in `src/content/landing.ts`. Keep server credentials out of client props, logs and dataLayer. Domain ports isolate adapters; route handlers delegate; `src/composition/container.ts` is the composition root. Use pnpm-lock.yaml in CI; the retained npm lockfile records the dependency installation bootstrap. Husky runs lint-staged. Configure the CI check as a required GitHub ruleset manually.

Add the original official SVG at `public/brand/bizgenix-logo.svg` unchanged. Add a verified/anonymized screenshot at `public/product/dashboard.webp`; otherwise the page labels its styled interface as illustrative. No testimonials, exact prices or unsupported performance numbers are introduced.

No external accounts, DNS, production deployment, CRM commercial contract or campaign settings are created automatically. Provider acceptance testing and manual setup are required before traffic. `vercel.json` requests a one-minute cron and requires a hosting plan that supports it; see the scheduler alternatives in the setup guide.

## Dashboard accounts and password recovery

Open **Settings ? Dashboard accounts** to invite someone to the same sales workspace. The first existing active account (ordered by creation time, then ID) is promoted to **Owner** when account management is first opened. Owners can invite administrators or other owners, change roles, deactivate and reactivate accounts. Administrators retain sales dashboard access but cannot manage accounts. Self-access changes are rejected; at least one active owner is retained. Accounts are deactivated rather than deleted so their history remains available.

An invitation creates an inactive account with an unknown random password hash. The recipient sets a password using a private, single-use link, valid for 48 hours. Only a SHA-256 digest of the token is stored in MongoDB. Owners receive the setup link once and may copy it directly if email is unavailable. Resending generates a new link and revokes the old link. Do not put setup links in issue trackers or public chat. All invited users access the same Mongo-backed sales data; this is one workspace, not separate tenants.

**Forgot password?** on the login page sends a 30-minute reset link to an active account. The API returns the same notice for known and unknown addresses. Request limits apply per email and client IP; reset submissions are separately limited. Passwords require at least 12 characters and at most 72 UTF-8 bytes, use bcrypt, and are changed together with token consumption in a Mongo transaction. A successful reset increments the account's session version, invalidating earlier sessions and other outstanding setup/reset links. Deactivation also revokes sessions and links. Tokens are carried in the URL fragment, cleared from the address bar after loading, and never returned by the public recovery API. Reopen the original link if the reset page is refreshed before completion.

Required configuration: `MONGODB_URI` (replica set), `ADMIN_JWT_SECRET`, and the canonical `NEXT_PUBLIC_SITE_URL`. For email delivery, set `RESEND_API_KEY` and `EMAIL_FROM`, verify the sender domain in Resend, and use HTTPS for the public site URL in production. A configured key does not mean that the sender domain is verified. Missing email configuration produces `EMAIL_NOT_CONFIGURED`; rejected deliveries log only `ADMIN_ACCESS_EMAIL_FAILED`. Recovery responses stay neutral even after a provider failure. Owners see invitation delivery failures and can copy the private link or resend. No password is sent by email.

Anonymous POST routes are `/api/admin/auth/login`, `/api/admin/auth/forgot-password`, and `/api/admin/auth/reset-password`; all enforce the existing origin checks. `/api/admin/users` and `/api/admin/users/:id` require authentication, and writes additionally require an owner. `/api/admin/users/:id/resend-invitation` requires an owner. Unknown admin routes remain protected. Never expose the API directly without the app's trusted proxy configuration; client-IP limits rely on the proxy supplying `x-forwarded-for` correctly.

Manual checks:

1. Open Settings as the existing owner; invite a controlled email as Administrator. Confirm its state is Invited and it cannot sign in yet.
2. Open the private setup link in a separate browser profile, set a password, and sign in. Confirm Dashboard opens and both accounts see the same meetings and leads.
3. Confirm the administrator sees account listings but cannot invite or change access; direct account-management writes return 403.
4. Use Forgot password with a controlled active account. Confirm the email arrives, the link works once, expired/reused links fail, and the old password and sessions stop working.
5. Resend an invitation and verify the previous link fails. Deactivate an account and verify its existing sessions and links fail. Confirm self-deactivation is rejected.
6. Complete these checks on a narrow mobile viewport. All automated account creation and password changes use a disposable replica-set database and a mocked email sender; no production account password is changed by automated tests.

### Appearance preferences

Settings ? Appearance offers Light and Dark. The choice saves immediately to the signed-in MongoDB admin account and is restored on page reload and future logins. Each account has its own preference; new accounts default to Light. The palette covers admin pages and portal drawers while preserving the public website styling. `PATCH /api/admin/auth/preferences` accepts only `{ "theme": "light" | "dark" }` for the authenticated user and enforces the existing origin checks. `GET /api/admin/auth/me` includes the saved theme. A failed save keeps the prior theme and shows an error.
