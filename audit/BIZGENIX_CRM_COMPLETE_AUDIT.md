# Bizgenix CRM Complete Audit

Audit date: 25 November 2026 (IST). Scope covers the workspace and [the live Bizgenix site](https://getcrm.bizgenix.ai).

Methods included source review, a credential-free preview build, local tests, live HTTPS/GET checks, and Chrome and Edge browser tests. Browser requests that could create records were intercepted. Third-party analytics destinations were observed at request initiation and blocked. Historical Lighthouse data is dated separately. Receiving CRM, email, advertising dashboards and sales operations are **Blocked** pending access.

## A. Executive Summary

- **Overall readiness: 38%**
- **Launch decision: NO-GO** for paid campaigns.
- **Open issues: 3 P0, 9 P1, 12 P2 and 3 P3.** The P0 lead-delivery item is a verification gate.
- **Top five blockers:**
  1. The live Book Free Demo flow cannot show bookable times. `/api/availability` returns HTTP 503: `A host calendar needs to be reconnected.`
  2. The final domain is running as a preview, not production: `noindex, nofollow`, a disallow-all robots file, empty sitemap, and a visible footer TODO for contact/privacy/terms.
  3. End-to-end lead delivery is unverified. The live database is connected, but the CRM adapter, notification delivery, salesperson assignment, retry cron and receiving records were inaccessible.
  4. No GTM/GA4/Meta/Ads request is made after consent. Paid-media attribution and conversion reporting are not operational.
  5. Privacy Policy, Terms and contact details are absent while the form asks visitors to confirm they have read a Privacy Policy.
- **Strongest areas:** clear problem/solution narrative; polished responsive design; safe server-side schema validation; same-origin enforcement; deduplication and durable-outbox architecture in source; passing build, lint, types, unit/contract tests and Chromium E2E suite; good lab performance.
- **Most important next action:** reconnect and verify both Google Calendar hosts, then run one controlled staging journey through lead creation, CRM receipt, notification, assignment and confirmed booking before any ad traffic.

The site is visually credible, but its actual campaign outcome is currently blocked. A visitor can understand the offer, yet the primary conversion path fails and marketing cannot attribute successful leads.

## B. Goal Achievement Scorecard

Scoring formula: each goal receives a 0-100 evidence-based score. `Weighted contribution = Weight x Current Score / 100`; total readiness is the sum of contributions. A **Blocked** downstream check is not treated as passed. No sales, conversion-rate or revenue result is inferred without real data.

| Business Goal             |   Weight | Current Score | Evidence                                                                                 | Gap                                                                                      |
| ------------------------- | -------: | ------------: | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Clear positioning         |      10% |            80 | Live hero states leads, pipeline and follow-up value; industry examples are visible      | Differentiation, implementation time, training/support and verified outcomes are weak    |
| Qualified-lead generation |      10% |            55 | Plan form asks company, contact, team size, plan and challenge                           | Industry/use case is not collected in the plan flow; privacy link is missing             |
| Form conversion           |      10% |            55 | Client/server validation, loading state, retry copy, honeypot and responsive modal exist | Live positive submission was not sent; no production success proof; privacy mismatch     |
| Lead delivery             |      15% |            20 | Database health is connected; source creates CRM and notification outbox jobs            | Receiving CRM/email, real adapter and retry processing are Blocked                       |
| Demo booking              |      15% |             0 | Live modal exposes a recoverable error state                                             | Availability is HTTP 503 because a host calendar needs reconnection                      |
| Conversion tracking       |      10% |            10 | Consent defaults denied; UTMs persist after acceptance; source emits lead/booking events | GTM is absent live; required interaction events and platform delivery are missing        |
| Mobile experience         |      10% |            85 | Nine viewports pass overflow checks; mobile menu and sticky CTA work                     | Failed booking dominates the key mobile journey; full manual second-browser test Blocked |
| Performance               |       5% |            85 | Lighthouse Performance 93; LCP 1.1s mobile, 0.5s desktop; CLS 0                          | TBT 320/220ms and about 118 KiB unused JS opportunity                                    |
| Sales handoff             |      10% |            20 | Source supports routing emails and presenter-aware notification                          | Actual assignment, SLA, inbox receipt and ownership tracking are Blocked                 |
| Reporting capability      |       5% |            10 | UTM fields and CRM IDs exist in schema/source                                            | GA4/Ads/Meta/CRM reports are not connected or verifiable                                 |
| **Total**                 | **100%** |       **38%** | Weighted sum = 38.25, rounded to 38                                                      | P0/P1 work remains                                                                       |

## C. Page and Feature Inventory

| Page/Feature                 | Route                                       | Purpose                                                            | Status         | Evidence                                                                                                         |
| ---------------------------- | ------------------------------------------- | ------------------------------------------------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------------- |
| Landing page                 | `/`                                         | Positioning, features, industries, plans, FAQs and conversion CTAs | Partial        | Live HTTP 200; responsive evidence in `audit/evidence/live-*.png`                                                |
| Demo modal                   | Client dialog from `/`                      | Choose time, capture details, create booking                       | Failed         | Live error screenshot `live-mobile-demo-error.png`; availability HTTP 503                                        |
| Plan enquiry modal           | Client dialog from `/`                      | Capture plan-qualified lead                                        | Partial        | Intercepted validation test passed; live successful delivery Blocked                                             |
| Get Started                  | Client action                               | Redirect to CRM registration                                       | Partial        | Source defaults to `https://crm.bizgenix.ai/register`, outside required final domain (`src/config/site.ts:8-10`) |
| Cookie consent               | Client banner                               | Consent Mode v2 and attribution storage                            | Partial        | Denied default and preference change work; no GTM loads live                                                     |
| Mobile navigation/sticky CTA | Client UI                                   | Mobile discovery and conversion access                             | Passed         | Chromium at 320-412px; no horizontal overflow                                                                    |
| Availability API             | `/api/availability`                         | Read public Google host slots                                      | Failed         | Live HTTP 503 on 25 Nov 2026 in Chrome and Edge                                                                  |
| Lead API                     | `/api/leads`                                | Validate, deduplicate and persist lead                             | Partial        | Local API E2E passed; live successful POST intentionally not sent                                                |
| Booking API                  | `/api/bookings`                             | Confirm chosen Google/Cal.com slot                                 | Blocked        | Requires valid lead capability and functioning calendars                                                         |
| Booking status               | `/api/bookings/status`                      | Minimal capability-protected status                                | Passed locally | E2E rejects missing capability and returns pending with valid token                                              |
| Cal.com webhook              | `/api/webhooks/calcom`                      | Signed legacy booking lifecycle                                    | Partial        | Signature tests pass; live provider flow Blocked                                                                 |
| Google OAuth setup           | `/calendar/setup` and callback/connect APIs | Connect two host calendars                                         | Blocked        | Requires setup secret and host account access                                                                    |
| Outbox retry worker          | `/api/cron/outbox`                          | Retry CRM, email and Meta delivery                                 | Partial        | Auth tests pass; live scheduler/executions Blocked                                                               |
| Health                       | `/api/health`                               | Database readiness                                                 | Passed         | Live JSON: `status: ok`, `database: connected`                                                                   |
| Robots                       | `/robots.txt`                               | Crawl policy                                                       | Failed         | Live `Disallow: /`                                                                                               |
| Sitemap                      | `/sitemap.xml`                              | Search discovery                                                   | Failed         | Live empty URL set                                                                                               |
| 404                          | unknown route                               | Recovery                                                           | Passed         | Live HTTP 404 with branded Back to home action                                                                   |
| Open Graph/icon              | `/opengraph-image`, `/icon`                 | Social/share and favicon assets                                    | Passed         | Metadata and generated URLs present in live HTML                                                                 |

Architecture inventory: Next.js 16.4.2 App Router, React 19.3, strict TypeScript, Zod/react-hook-form, Prisma/PostgreSQL, Google Calendar plus optional Cal.com, Upstash rate limiting, Resend notifications, HTTP CRM adapter, Meta CAPI, GTM loader and Sentry. Deployment artifacts include `vercel.json`, but the live server is nginx; external scheduler configuration is therefore **Blocked**.

Repository comparison: `src/app/page.tsx:64-86` composes navigation, hero, problem, features, industries, process, product proof, plans, booking, FAQ, final CTA and footer. `prisma/schema.prisma:33-138` defines leads, bookings, OAuth connections, reservations, webhook receipts and retry jobs. The privileged calendar setup uses a setup secret and OAuth state. Sales login, assignment and closing screens are outside this repository. `.env.example` separates public URL/contact/tag settings from server-only database, provider and signing settings. The workspace has the transparent brand PNG and prefers it in `src/config/site.ts:28-37`. Live still served the JPG in Chrome and Edge.

## D. Complete Issue Register

| ID      | Area                    | Issue                                                                                                                                                  | Severity | Evidence                                                                                                                                                                   | User/Business Impact                                                                                      | Recommended Fix                                                                                                 | Acceptance Criteria                                                                                                             |
| ------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| BGX-001 | Demo booking            | **Failed:** live host availability returns 503 because a host calendar must be reconnected                                                             | P0       | Live `/api/availability`; `evidence/2026-11-25-demo-mobile.png`; `src/components/booking/GoogleCalendarSlots.tsx:121`                                                      | Primary CTA cannot produce a booked demo                                                                  | Re-authorize hosts and offer a staffed fallback when scheduling is unavailable                                  | Both hosts can return slots; a controlled booking produces event and invite; unavailable state provides a working fallback      |
| BGX-002 | Deployment              | **Failed:** final domain is running in preview and bypasses production configuration gates                                                             | P0       | `X-Robots-Tag: noindex, nofollow`; footer Preview TODO; production checks at `src/config/env.ts:145-185`                                                                   | Unverified CRM/privacy/tracking settings can reach paid visitors                                          | Deploy with `APP_ENV=production` only after all required variables and real CRM contract are verified           | Build starts with production settings; preview TODO absent; production guard passes; release checklist signed                   |
| BGX-003 | Lead delivery           | **Blocked:** no evidence that a live lead reaches the real CRM, notification inbox, assigned salesperson and retry queue                               | P0       | Source queues CRM/notify jobs at `src/infrastructure/prisma/repositories.ts:71-89`; destination access absent                                                              | Leads may be stored but never actioned                                                                    | Run one controlled staging lead through the real HTTP CRM, email and outbox; document owner/SLA                 | CRM record, source/UTMs, owner, notification and completed outbox job all share one lead ID                                     |
| BGX-004 | Analytics               | **Not Implemented live:** no GTM, GA4, Meta or Ads network request after consent                                                                       | P1       | `live-tracking-results.json` shows zero platform requests; GTM is conditional at `src/components/Tracking.tsx:28-33`                                                       | Marketing cannot measure or optimize campaigns                                                            | Configure approved GTM container, GA4, Meta and Ads tags with consent checks                                    | Accepting consent loads one GTM container; DebugView/Test Events/Ads diagnostics receive non-PII events once                    |
| BGX-005 | Event design            | **Not Implemented:** demo click, form start, validation error, contact clicks and plan selection events are absent                                     | P1       | `src/components/actions/Actions.tsx:33-43`, `src/components/booking/DetailsForm.tsx:51-70`; booking events in `GoogleCalendarSlots.tsx:225` and `CalEmbed.tsx:70`          | Funnel drop-off cannot be diagnosed                                                                       | Add stable interaction events and dedupe rules                                                                  | Interaction and outcome events fire as specified without raw PII                                                                |
| BGX-006 | SEO                     | **Failed:** indexing is blocked and sitemap is empty                                                                                                   | P1       | Live robots disallows `/`; headers/meta say noindex; Lighthouse SEO 69                                                                                                     | Organic discovery and landing-page quality signals are suppressed                                         | Switch to production indexing only after P0s; include canonical home URL in sitemap                             | Robots allows `/`; no noindex header/meta; sitemap contains canonical 200 URL; Lighthouse crawlable audit passes                |
| BGX-007 | Privacy/trust           | **Failed:** Privacy, Terms, contact email and phone are missing; form consent says Privacy Policy but shows TODO text                                  | P1       | Footer screenshot; `src/app/page.tsx:90-113`; `DetailsForm.tsx:205-217`                                                                                                    | Consent is not informed; visitors cannot verify/contact the business                                      | Publish approved policies and business contact details; link the exact consent text                             | Privacy/Terms return 200 on final domain; footer and form links are keyboard accessible; legal approves text                    |
| BGX-008 | Pricing                 | **Failed:** supplied prices are omitted from live plan cards and FAQ directs users to ask                                                              | P1       | `src/content/landing.ts:122-141,165-167`; live plan screenshot                                                                                                             | Higher-friction, lower-intent leads and avoidable pricing objections                                      | Display approved base prices, GST note, inclusions/exclusions and quote conditions                              | Cards show 5 users INR 50,000 + GST; 10 users INR 1,00,000 + GST; unlimited INR 1,50,000 + GST, subject to approved terms       |
| BGX-009 | CTA routing             | **Partial:** Get Started attempts `crm.bizgenix.ai/register` outside the specified final domain                                                        | P1       | Dated Chrome and Edge files show intercepted navigation with UTM preserved; `src/config/site.ts:8-10`, `src/components/actions/Actions.tsx:35-40`                          | Registration outcomes and attribution continuity after handoff are unverified                             | Use the required domain for the enquiry flow or agree a tracked registration handoff                            | Approved HTTPS destination preserves allowed campaign fields and reconciles the completed outcome                               |
| BGX-010 | Sales operations        | **Blocked:** assignment, response SLA, demo-to-proposal stages and closing reports are not verifiable                                                  | P1       | Routing variables exist in `.env.example:56-59`; no CRM/dashboard access                                                                                                   | Even captured leads may not be followed through to revenue                                                | Define qualifier/presenter/closer ownership, SLA and status taxonomy in CRM                                     | Test lead is assigned within SLA and progresses through Contacted, Demo, Proposal, Won/Lost with timestamps                     |
| BGX-011 | Test coverage           | **Blocked:** database integration tests were skipped because `TEST_DATABASE_URL` is absent                                                             | P1       | `npm run test:integration`: 2 files/2 tests skipped                                                                                                                        | Atomic dedupe, concurrency and persistence are not proven in this environment                             | Run CI integration suite against disposable PostgreSQL                                                          | No skipped integration test; concurrency/dedupe/outbox claim tests pass and logs are retained                                   |
| BGX-012 | Accessibility           | **Failed:** illustrative dashboard jumps to H3/H4/H5 without a preceding H2 in that component                                                          | P2       | Lighthouse 98; `src/components/Dashboard.tsx:30-55,132`                                                                                                                    | Screen-reader heading navigation is confusing                                                             | Use non-heading styling for decorative UI labels or a logical hierarchy                                         | Lighthouse heading-order passes and manual screen-reader outline is sequential                                                  |
| BGX-013 | Dependencies            | **Failed:** npm lockfile advisory scan reports 3 high and 6 moderate package entries                                                                   | P2       | `npm.cmd audit --omit=dev --json`, 25 Nov; `package.json` and `package-lock.json`; Next, Sentry and Prisma CLI dependency chains                                           | Affected installed versions require reachability triage; runtime impact is unverified                     | Verify the pnpm deployment graph and review applicable advisories before upgrades                               | Release graph has no unresolved applicable high or moderate issues; build/tests pass                                            |
| BGX-014 | Formatting/CI           | **Failed:** Prettier reported 130 files in the audit snapshot                                                                                          | P2       | `npm.cmd run format:check` exit 1; `.github/workflows/ci.yml` invokes the check                                                                                            | CI/review noise and an enforced check can stop a release                                                  | Agree formatting policy and separate generated evidence from source formatting                                  | Format gate exits 0 without unrelated semantic changes                                                                          |
| BGX-015 | Product proof           | **Not Implemented:** hero uses an explicitly illustrative workspace, not a verified screenshot/video                                                   | P2       | `src/components/Dashboard.tsx:4-7`; `site.dashboard` only detects optional asset at `src/config/site.ts:39`                                                                | Buyers cannot validate real product depth                                                                 | Add verified, anonymized screenshots or a short product tour with captions                                      | Product proof is current, privacy-reviewed and maps to sold features                                                            |
| BGX-016 | Trust proof             | **Not Implemented:** no verified testimonials, logos, case studies, security/support facts or implementation proof                                     | P2       | Live page inventory and repository content                                                                                                                                 | High-consideration CRM objections remain unresolved                                                       | Add only approved evidence: customer story, support model, onboarding steps and security/data facts             | Each claim has an owner/source/date; no fabricated metric; mobile layout remains clean                                          |
| BGX-017 | Copy                    | **Partial:** implementation time, training, support, onboarding and post-submit expectations are not answered                                          | P2       | FAQ only covers audience/demo/AI/customization/pricing at `src/content/landing.ts:147-167`                                                                                 | Qualified buyers must ask basic questions; uncertainty lowers conversion                                  | Add approved FAQs and a clear post-submit promise                                                               | Copy states response channel/time only if operationally guaranteed; sales/legal approve                                         |
| BGX-018 | Performance             | **Partial:** TBT is 320ms mobile/220ms desktop and Lighthouse estimates 118 KiB unused JS                                                              | P2       | Lighthouse 13.6 JSON, 23 Nov 2026                                                                                                                                          | Slower interaction on lower-end paid-traffic devices                                                      | Profile Framer Motion/dialog/calendar bundles; defer non-critical client code; remove legacy output where safe  | Mobile TBT under 200ms in 3 median runs; no regression in booking/consent                                                       |
| BGX-019 | Security headers        | **Partial:** CSP permits `unsafe-inline`; HSTS is absent because live is preview; framework/server versions are disclosed                              | P2       | Live response headers; `next.config.ts:15-29,49-56`                                                                                                                        | Reduced XSS defense-in-depth and unnecessary fingerprinting                                               | Move to production HSTS; evaluate nonce/hash CSP; disable `X-Powered-By`; minimize server header                | HSTS present on final HTTPS host; CSP report has no violation; inline policy is risk-approved or removed                        |
| BGX-020 | Privacy operations      | **Not Implemented/Blocked:** retention, deletion, data-subject request and consent-withdrawal operations have no verified owner                        | P2       | Architecture notes identify approval need; no live policy/dashboard access                                                                                                 | Compliance requests may be inconsistent; queued CRM/email data may remain                                 | Approve retention schedule and cross-system deletion runbook                                                    | Policy names purpose, retention/contact; test erasure removes lead, booking, outbox and CRM copy with audit log                 |
| BGX-021 | Contact conversion      | **Not Implemented live:** no phone, email or WhatsApp contact action is visible                                                                        | P2       | Missing contact env; footer TODO                                                                                                                                           | Visitors who cannot book have no fallback                                                                 | Add approved phone/email; add WhatsApp only if staffed and consent-compliant                                    | Links work on mobile, are tracked without PII and have documented response ownership                                            |
| BGX-022 | Rate limiting           | **Partial/Blocked:** source falls back to in-process rate limiting when Upstash is absent                                                              | P2       | `src/composition/container.ts:24-30`; `src/infrastructure/limiter.ts:38-64`                                                                                                | Multi-instance protection can be inconsistent                                                             | Confirm Upstash in production and alert on rate-limit provider failure                                          | Production diagnostics prove distributed limiter; burst/duplicate test returns expected 429 without blocking normal use         |
| BGX-023 | Monitoring              | **Blocked:** Sentry, outbox failure alerts and cron execution are not observable                                                                       | P2       | Optional DSNs in `.env.example`; retry alert source at `ProcessOutbox.ts:18-21`; no dashboard access                                                                       | Silent integration failures may persist                                                                   | Connect monitoring, cron heartbeat and actionable alert routing                                                 | Forced staging failure creates one redacted alert with job ID and successful retry evidence                                     |
| BGX-024 | Browser coverage        | **Partial:** Chrome and Edge retested, both Chromium; Firefox, WebKit and real phones remain blocked                                                   | P3       | `evidence/2026-11-25-chrome.json`, `evidence/2026-11-25-edge.json`                                                                                                         | Browser-engine and physical-device regressions may escape                                                 | Add Firefox/WebKit and a real-device release check                                                              | Critical journeys pass the supported browser/device matrix                                                                      |
| BGX-025 | Real-user performance   | **Blocked:** no CrUX/RUM data is available; Lighthouse is lab-only                                                                                     | P3       | No GA4/RUM access; Lighthouse evidence only                                                                                                                                | Real paid-device performance cannot be assessed                                                           | Enable privacy-approved web-vitals/RUM reporting after consent strategy review                                  | 28-day p75 LCP/INP/CLS report segmented by device and campaign is available                                                     |
| BGX-026 | Consent and attribution | **Partial:** current URL click IDs can enter lead attribution and cross-domain handoff after rejection; Meta CAPI has a separate initial-consent check | P1       | `src/lib/tracking.ts:54-86,112-118`; `src/components/booking/DetailsForm.tsx:51-58`; `src/infrastructure/crm/http/mapper.ts:3-19`; `src/infrastructure/delivery.ts:74-104` | Rejection blocks storage and browser tags while sharing rules for marketing identifiers remain unverified | Have Management and Marketing approve a field-by-field purpose and destination policy, then enforce and test it | Accept, reject and withdraw scenarios show only approved fields at each destination; hashed identifiers are explicitly reviewed |
| BGX-027 | Branding                | **Failed:** live still serves the older grey-background JPG                                                                                            | P3       | Browser JSON logo URL and `evidence/2026-11-25-1366x768.png`; workspace preference in `src/config/site.ts:28-37`                                                           | Visible header/footer brand mismatch                                                                      | Include approved transparent logo in the next verified release                                                  | Live header and footer show transparent artwork and keep the CRM label on mobile and desktop                                    |

### Exact replacement copy for critical content gaps

**Pricing section intro**

> Choose a plan based on the number of CRM users. Prices below are the approved base package prices; GST is additional. We will confirm scope, integrations, onboarding and any usage-based charges before you buy.

**Plan cards**

- `5 Users - INR 50,000 + GST`
- `10 Users - INR 1,00,000 + GST`
- `Unlimited Users - INR 1,50,000 + GST`

Use `Book a plan consultation` instead of `Get Plan Details` when the price is already visible.

**Broken booking state**

> Demo scheduling is temporarily unavailable. Email us at [approved address] or call [approved number], and our team will help you choose a time. We have not submitted your details.

**What happens after submission?**

> After you submit, our CRM team will review your team size and sales workflow, then contact you using the details you provided to confirm the next step.

Sales approval is required before publishing this promise. Add a response-time commitment once it can be measured.

**Implementation FAQ**

> Implementation time depends on your workflow, data, integrations and user count. After a short discovery call, we will provide a written scope, timeline and responsibilities before work starts.

**Training and support FAQ**

> Training and support are confirmed in your proposal. We will state the included sessions, support channel, hours and any additional charges before purchase.

**Get Started CTA**

Until a true self-serve flow exists, replace `Get Started` with `Discuss Your CRM Setup`. Keep the visitor on the final domain and open the qualified enquiry flow.

**Privacy consent copy, subject to policy approval**

> I agree to be contacted about this enquiry. Read the Privacy Policy to see how Bizgenix handles your details.

### Technical, UX and acquisition review

- **Positioning and proof.** The live hero explains lead follow-up and the page shows practical industry workflows. `src/components/sections/Proof.tsx` is an invitation to a walkthrough and `src/components/Dashboard.tsx:4-7` shows illustrative product UI. A documented onboarding example and an approved screenshot beside the relevant feature would reduce uncertainty. Verify that sales can substantiate every displayed capability and that users can distinguish optional integrations from plan inclusions.
- **Header and conversion hierarchy.** Dated 320 px, 390 px and 1366 px screenshots show the headline, plan hierarchy and consent layer. Give the failed booking panel one staffed fallback with a clear action. Verify that the CTA and error copy remain visible and keyboard reachable at 320 px and 200% zoom. Prefer testing the existing sticky CTA against qualified enquiry and demo-held rates once booking is restored.
- **Technical SEO.** Live canonical, social metadata and main heading are present. The crawl block is independently confirmed by homepage header, robots and sitemap. `src/app/layout.tsx:14-34`, `src/app/robots.ts`, and `src/app/sitemap.ts` tie policy to the environment. Organic content candidates include “Bizgenix CRM,” “lead management CRM for Indian businesses,” “sales follow-up CRM” and industry-specific pages with original proof. These are intent hypotheses with no asserted search volume. Add business identity and contact details once approved.
- **Security and privacy.** The observed HTTPS response sets CSP, nosniff, frame denial, a referrer policy and restricted permissions. No HSTS appeared in the 25 Nov homepage HEAD response. `next.config.ts:15-56` enables HSTS in production and includes broad inline scripting. `src/infrastructure/origin.ts`, `src/shared/schemas.ts`, and `src/infrastructure/limiter.ts` cover same-origin checks, structured input and rate control; local API tests exercise guard behavior. The logger redacts selected fields at `src/infrastructure/logger.ts:3-11`. Production header coverage, proxy/IP trust, log retention, distributed throttling, provider events and deployed secret inventory require infrastructure access. The scoped review found no exposed credential in the inspected evidence and makes no claim about the complete deployment secret inventory.
- **Deployment and maintainability.** README still names an SVG-only gate, while `next.config.ts:6-14` accepts SVG, PNG or JPG. Existing CI includes a disposable PostgreSQL job. This workstation lacks a configured disposable DB. Verify the actual deployed revision, approved brand asset and successful CI run before release.

## E. Lead Funnel Status

| Funnel Stage           | Current Implementation                                    | Status         | Gap                                               | Required Action                                    | Verification                                     |
| ---------------------- | --------------------------------------------------------- | -------------- | ------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------ |
| Advertisement/campaign | No connected platform evidence                            | Blocked        | Campaign IDs, landing URLs and UTMs not verified  | Configure controlled test campaigns                | Click test ad and retain platform click ID       |
| Landing page           | Live responsive single page                               | Passed         | Preview/noindex configuration                     | Promote only after P0/P1                           | HTTP 200, production headers and screenshots     |
| CTA click              | Buttons/modal work                                        | Partial        | Demo click not tracked; Get Started leaves domain | Add events and approved routing                    | One event per click with CTA/location            |
| Lead form              | Demo and plan forms exist                                 | Partial        | Demo blocked upstream; live success not sent      | Fix calendars/privacy then controlled test         | Valid, invalid, slow and error states pass       |
| Validation             | Zod client/server, required consent, phone/email rules    | Passed locally | Live API negative/positive POST not exercised     | Keep schema parity test                            | 422 invalid; normalized valid payload            |
| Successful submission  | API persists then returns lead ID                         | Blocked live   | No safe production test record authorized         | Use staging/approved test lead                     | UI success and stable lead/event ID              |
| CRM/database entry     | PostgreSQL health connected; outbox/CRM adapter in source | Blocked        | Real CRM record not visible                       | Verify real HTTP adapter contract                  | Matching lead in DB and CRM                      |
| Salesperson assignment | Email routing variables/source exist                      | Blocked        | No owner/SLA evidence                             | Configure rule and owner                           | CRM owner populated and notified                 |
| Notification           | Resend per-recipient source exists                        | Blocked        | Inbox/provider delivery inaccessible              | Send controlled staging notification               | Provider delivered + inbox received              |
| Follow-up              | CRM capability claimed                                    | Blocked        | No task/SLA workflow evidence                     | Implement/verify follow-up task                    | Task assigned with due date and audit trail      |
| Meeting booking        | Direct Google Calendar UI/API                             | Failed         | Host token must be reconnected                    | Re-authorize hosts                                 | Slot, event, invite and Meet/link verified       |
| Demo                   | Human process outside repository                          | Blocked        | Attendance/outcome not tracked                    | Define demo status                                 | CRM demo held/no-show recorded                   |
| Proposal               | CRM process outside repository                            | Blocked        | No proposal stage/report                          | Define stage and fields                            | Proposal date/value visible                      |
| Customer conversion    | Reserved future, no payment integration                   | Blocked        | Won/revenue source not connected                  | Define CRM won event; do not invent purchase event | Closed-won reconciles to approved revenue source |

## F. Tracking Matrix

| Event                         | Trigger                                      | GA4                               | Meta                             | CRM                             | Status               | Evidence                                         |
| ----------------------------- | -------------------------------------------- | --------------------------------- | -------------------------------- | ------------------------------- | -------------------- | ------------------------------------------------ |
| `page_view`                   | Initial page load after consent/config rules | No live request                   | No live request                  | N/A                             | Not Implemented live | Zero platform requests after consent             |
| `consent_granted`             | Accept cookie choice                         | dataLayer only                    | dataLayer only                   | N/A                             | Partial              | Live dataLayer includes UTMs                     |
| `cta_click` / Book Demo click | Demo CTA                                     | Missing                           | Missing                          | Missing                         | Not Implemented      | No source call in `Actions.tsx:33-43`            |
| `get_started_click`           | Get Started                                  | dataLayer source only             | Tag absent                       | Missing                         | Partial              | `Actions.tsx:35-38`                              |
| `form_start`                  | First form interaction                       | Missing                           | Missing                          | Missing                         | Not Implemented      | No source call                                   |
| `form_validation_error`       | Invalid submit/blur                          | Missing                           | Missing                          | Missing                         | Not Implemented      | No source call                                   |
| `generate_lead`               | Accepted `/api/leads` response               | dataLayer source only             | Tag absent                       | Lead/outbox expected            | Partial/Blocked      | `DetailsForm.tsx:66-70`; live delivery Blocked   |
| `demo_booking_confirmed`      | Provider-confirmed booking                   | dataLayer source only             | CAPI source exists; live blocked | Booking update source exists    | Failed live          | Calendar 503; source call in Google/Cal adapters |
| `whatsapp_click`              | WhatsApp action                              | N/A                               | N/A                              | N/A                             | Not Implemented      | No live action                                   |
| `phone_click`                 | Phone link                                   | Missing                           | Missing                          | N/A                             | Not Implemented live | Contact phone absent                             |
| `email_click`                 | Email link                                   | Missing                           | Missing                          | N/A                             | Not Implemented live | Contact email absent                             |
| `pricing_plan_select`         | Plan CTA                                     | Missing                           | Missing                          | Plan captured only after submit | Not Implemented      | No source event                                  |
| `meeting_booking`             | Booking completion                           | Covered by confirmed event design | Intended Meta CAPI               | Intended CRM update             | Blocked              | Provider and dashboards unavailable              |

Recommended non-PII parameters: `cta_name`, `cta_location`, `form_kind`, `plan_name`, `validation_field` (field name only), `lead_id`, `event_id`, `booking_provider`, and allowlisted UTM/click IDs. Never send raw name, email, phone or free-text challenge to analytics/ad platforms.

Treat lead, event and click identifiers as potentially linkable. Review destination-by-destination allowlists. The code sends consent-gated hashed email/phone and matching IDs to Meta CAPI for bookings. Actual server-side delivery, withdrawal handling and tag mappings are blocked. Use `form_submit` for a valid submission attempt separately from `generate_lead` on API acknowledgement. Add Google Ads diagnostic verification for the agreed primary conversion. Preserve one approved identifier for browser/server dedupe where both are enabled.

## G. Device and Browser Test Matrix

| Device/Viewport               | Browser                  | Page/Flow Tested                                          | Result         | Evidence                                                                            |
| ----------------------------- | ------------------------ | --------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------- |
| 320x568                       | Chromium 156             | Full landing, overflow, CTA visibility                    | Passed layout  | `audit/evidence/live-320x568.png`                                                   |
| 360x800                       | Chromium 156             | Full landing, overflow                                    | Passed layout  | `live-360x800.png`                                                                  |
| 390x844                       | Chromium 156             | Landing, menu, demo error, plan validation                | Partial        | `live-390x844.png`, `live-mobile-demo-error.png`, `live-mobile-form-validation.png` |
| 412x915                       | Chromium 156             | Full landing, sticky CTA                                  | Passed layout  | `live-412x915.png`                                                                  |
| 768x1024                      | Chromium 156             | Tablet portrait                                           | Passed layout  | `live-768x1024.png`                                                                 |
| 1024x768                      | Chromium 156             | Tablet/desktop landscape                                  | Passed layout  | `live-1024x768.png`                                                                 |
| 1366x768                      | Chromium 156             | Desktop navigation/sections                               | Passed layout  | `live-1366x768.png`                                                                 |
| 1440x900                      | Chromium 156             | Desktop                                                   | Passed layout  | `live-1440x900.png`                                                                 |
| 1920x1080                     | Chromium 156             | Wide desktop                                              | Passed layout  | `live-1920x1080.png`                                                                |
| Desktop Chrome device profile | Playwright Chromium      | CTA, forms, booking retries, consent, keyboard, axe, APIs | Passed locally | 27 E2E passed overall                                                               |
| iPhone 13 profile             | Playwright Chromium      | Mobile menu, sticky CTA, forms, booking, axe              | Passed locally | 27 passed; 1 desktop-only intentional skip                                          |
| 844x390 phone landscape       | Installed Chrome 158     | Landing                                                   | Passed layout  | `evidence/2026-11-25-844x390.png`                                                   |
| 390x844 and 1366x768          | Installed Edge 158       | Landing, consent, three plan cards, demo                  | Partial        | No overflow; booking 503 in both views; `evidence/2026-11-25-edge.json`             |
| Firefox/WebKit/Safari         | Not installed/configured | Critical flow                                             | Blocked        | Playwright config has Chromium projects only                                        |

On 25 November, installed Chrome retested all nine requested sizes plus phone landscape. All returned 200, fit the viewport and reported zero uncaught page errors on initial load. Mobile menu opened and Escape restored focus in Chrome and Edge. Viewport screenshots are under `evidence/2026-11-25-*.png`. Physical keyboards on phones, screen readers, zoom and formal contrast sampling remain release gates.

## H. Performance Results

Lab test date: 23 November 2026, approximately 17:35 IST. Tool: Lighthouse 13.6.0 with system Chrome, live final domain. These are single synthetic runs, not real-user data. Network/CPU conditions are Lighthouse defaults; results may vary.

25 November spot measurements in headless Chrome 158 on Windows, with fresh page contexts and external requests blocked, recorded TTFB 56-89 ms, FCP 316-608 ms and 282,594 transferred script bytes per viewport. Timing is unthrottled and includes network/environment variation. Current Lighthouse LCP/CLS/TBT were not remeasured. See the dated Chrome JSON for per-viewport values.

| Metric                |  Mobile | Desktop | Interpretation                        |
| --------------------- | ------: | ------: | ------------------------------------- |
| Performance score     |      93 |      93 | Good lab baseline                     |
| Accessibility score   |      98 |      98 | One heading-order failure             |
| Best Practices        |     100 |     100 | Passed tested audits                  |
| SEO                   |      69 |      69 | Indexing blocked                      |
| FCP                   |    1.1s |    0.5s | Good                                  |
| LCP                   |    1.1s |    0.5s | Good lab result                       |
| CLS                   |       0 |       0 | Excellent                             |
| TBT                   |   320ms |   220ms | Needs reduction for lower-end devices |
| Speed Index           |    1.1s |    0.9s | Good                                  |
| Time to Interactive   |    5.1s |    1.0s | Mobile hydration/JS concern           |
| Server response audit |    20ms |    30ms | Warm/cached lab request               |
| Total transfer        | 861 KiB | 858 KiB | Moderate                              |

Additional evidence: Playwright navigation samples after the first cold request observed TTFB mostly 65-104ms; one cold 320px sample was about 999ms. Resource timing reported about 656 KB transferred and about 283 KB JavaScript on cached test runs. Lighthouse estimated about 118 KiB unused JavaScript and 14 KiB legacy-JS savings. No CrUX, GA4 Web Vitals or RUM dataset was accessible, so field LCP/INP/CLS are **Blocked**. Lighthouse's `interactive` value is not field INP and is not presented as such.

## I. Build and Test Results

| Command/Test                                                        | Result  | Important Output                                                   | Recommended Action                                     |
| ------------------------------------------------------------------- | ------- | ------------------------------------------------------------------ | ------------------------------------------------------ |
| `node --version`                                                    | Passed  | v24.21.0, matches Node 24 requirement                              | Keep CI pinned                                         |
| documented `pnpm` command                                           | Blocked | `pnpm.cmd` not found on host                                       | Install/pin Corepack pnpm in CI/dev image              |
| `npm run lint`                                                      | Passed  | Exit 0                                                             | Keep required                                          |
| `node node_modules/typescript/bin/tsc --noEmit --incremental false` | Passed  | Exit 0 on 25 Nov; disabled incremental cache writes                | Keep required                                          |
| `npm test`                                                          | Passed  | 5 files, 49 tests passed                                           | Add missing interaction-event tests                    |
| `npm run build`                                                     | Passed  | Next 16.4.2; 17 routes generated                                   | Run with production env in release pipeline            |
| `npm.cmd run format:check`                                          | Failed  | Exit 1; 130 files reported at run time                             | Normalize formatting in dedicated change               |
| `npm run test:integration`                                          | Blocked | 2 files/2 tests skipped                                            | Provide disposable `TEST_DATABASE_URL`                 |
| `npm.cmd run test:e2e -- --config audit/playwright.audit.config.ts` | Passed  | 27 passed, 1 intentional desktop skip, 33.9 s                      | Keep browser profiles in CI; add an independent engine |
| Live responsive Chromium                                            | Partial | 9/9 no overflow; primary booking failed                            | Fix calendar and repeat                                |
| Lighthouse mobile/desktop                                           | Partial | 93/98/100/69 both profiles                                         | Fix indexing/heading and optimize JS                   |
| `npm.cmd audit --omit=dev --json`                                   | Failed  | Exit 1; 9 npm-lock package entries: 3 high, 6 moderate, 0 critical | Triage reachability in the pnpm release graph          |
| Git status/diff                                                     | Blocked | Git executable unavailable                                         | Review audit-only changes with normal Git client       |

The bundled Playwright Chromium binary was absent. The rerun uses the installed system Chrome via an audit-only configuration. The production compilation used preview environment settings with provider credentials cleared.

## J. Prioritized Pending Work

### 1. Must fix before campaign launch

1. Reconnect both Google Calendar hosts and verify a confirmed demo end to end.
2. Deploy with production configuration and verify the real CRM contract, notifications and outbox retry scheduler.
3. Publish Privacy, Terms and contact details; remove preview TODO.
4. Configure GTM/GA4/Meta/Ads with consent and verify events/deduplication.
   Approve and enforce identifier handling for consent acceptance, rejection and withdrawal.
5. Remove noindex/disallow and populate sitemap only after the above pass.
6. Display the approved prices and clarify inclusions/implementation/support.
7. Resolve Get Started final-domain routing.

### 2. Fix within the first week

1. Add the complete interaction event taxonomy.
2. Run database integration tests and Firefox/WebKit critical-flow tests.
3. Upgrade applicable vulnerable dependencies.
4. Fix heading hierarchy and formatting check.
5. Add monitoring/cron heartbeat and verify redacted alerts.

### 3. Improve after real lead data is available

1. Optimize copy/CTA order using qualified-lead and demo-held rates, not raw form volume.
2. Add verified case studies and real product proof.
3. Reduce unused JavaScript and validate on low-end Android devices.
4. Build campaign, funnel-stage and sales-velocity reports.
5. Run A/B tests only after event integrity and sample-size rules are approved.

### 4. Blocked items requiring credentials, access or business confirmation

- CRM records, adapter credentials and assignment rules.
- Resend delivery logs and sales inboxes.
- Google Calendar host OAuth accounts.
- GTM, GA4, Meta Events Manager and Google Ads.
- Sentry and infrastructure/cron logs.
- Privacy/Terms/retention approval and official support/contact information.
- Pricing inclusions, validity, implementation scope and usage charges.
- Sales SLA, demo/proposal/won stage definitions and reporting access.

## K. Execution Plan

| Phase | Priority | Exact Action                                                                  | Owner                            | Dependency                       | Effort | Acceptance Criteria                                             |
| ----- | -------- | ----------------------------------------------------------------------------- | -------------------------------- | -------------------------------- | -----: | --------------------------------------------------------------- |
| 1     | P0       | Re-authorize Khushi and Pranesh calendars; verify slots, event and invite     | Backend                          | Host OAuth access                |   3-5h | Controlled booking confirmed end to end                         |
| 1     | P0       | Put an approved contact fallback in the unavailable booking state             | Aahana / Sales                   | Staffed contact channel          |   2-4h | Visitor can request help after a failed availability response   |
| 1     | P0       | Configure production env and verified HTTP CRM adapter                        | Backend / DevOps                 | CRM contract/credentials         |  6-10h | Production guard passes; CRM record has stable ID/UTMs          |
| 1     | P0       | Verify email routing, owner assignment and outbox cron on nginx deployment    | DevOps / Sales                   | Inbox and scheduler access       |   4-6h | Lead notification/assignment within agreed SLA; retry completes |
| 1     | P1       | Publish Privacy, Terms, contact details and retention contact                 | Management / Aahana              | Legal approval                   |   4-8h | Links return 200 and consent text is approved                   |
| 1     | P1       | Put approved prices and commercial qualifiers on cards/FAQ                    | Management / Marketing / Aahana  | Pricing approval                 |   3-5h | All three supplied prices and GST note visible                  |
| 2     | P1       | Configure one GTM container with GA4, Meta and Ads tags                       | Marketing                        | Platform access/IDs              |  6-10h | Debug/Test/diagnostic tools receive one consented event         |
| 2     | P1       | Implement missing interaction events and non-PII parameters                   | Aahana / Marketing               | Event specification              |   5-8h | Tracking matrix passes; no PII                                  |
| 2     | P1       | Approve and enforce destination-specific UTM and advertising identifier rules | Management / Marketing / Backend | Policy and platform review       |   4-8h | Accept/reject/withdraw tests match the approved map             |
| 2     | P1       | Confirm final-domain CTA strategy and preserve attribution                    | Management / Marketing / Aahana  | Product decision                 |   2-4h | Approved destination and UTM continuity verified                |
| 2     | P1       | Remove preview indexing block after launch gates pass                         | DevOps                           | Phase 1 completion               |   1-2h | Crawlable 200 canonical and populated sitemap                   |
| 2     | P1       | Run disposable-DB integration and full E2E release suite                      | Backend / Aahana                 | Test database                    |   3-5h | No skipped critical tests                                       |
| 3     | P2       | Fix heading outline and manual screen-reader/zoom checks                      | Aahana                           | None                             |   2-4h | WCAG audit and manual outline pass                              |
| 3     | P2       | Triage/update Next, Sentry and affected toolchain packages                    | Aahana / DevOps                  | Change window                    |   4-8h | Applicable high/moderate advisories cleared; suite green        |
| 3     | P2       | Reduce client JS and forced reflow                                            | Aahana                           | Profiling                        |  6-10h | Median mobile TBT under 200ms across 3 runs                     |
| 3     | P2       | Harden production headers and evaluate nonce/hash CSP                         | DevOps / Backend                 | Production host                  |   4-8h | HSTS present; CSP report clean; server disclosure minimized     |
| 4     | P2       | Add verified screenshots/case study/support/onboarding proof                  | Marketing / Sales / Management   | Approved assets/customer consent |  8-16h | Every claim traceable and privacy-approved                      |
| 4     | P3       | Build RUM and CRM funnel dashboard                                            | Marketing / Sales / Backend      | Clean events/stages              |  8-16h | Device/campaign/source-to-won report available                  |
| 4     | P3       | Run first CRO experiment on qualified-demo rate                               | Marketing / Aahana               | Sufficient clean data            |  6-10h | Pre-registered hypothesis, guardrails and sample rule           |

## L. Final Verification Checklist

- [ ] `APP_ENV=production` and production environment validation passes.
- [ ] Home, robots, sitemap, canonical and OG URLs use `getcrm.bizgenix.ai`.
- [ ] Both Google Calendar hosts are connected and show real slots.
- [ ] One controlled booking creates the correct host event and visitor invite.
- [ ] Valid lead appears in PostgreSQL and the real CRM with source/UTMs.
- [ ] Duplicate/rapid submit produces one identity and intended delivery revisions only.
- [ ] Sales qualifier/owner receives usable notification and accepts the lead.
- [ ] Outbox retry and failure alert work when CRM/email is temporarily unavailable.
- [ ] Privacy, Terms, consent, retention contact and business contact details are live.
- [ ] Approved prices, GST note, inclusions and implementation/support facts are visible.
- [ ] GTM loads only after acceptance; rejection sends no analytics/ad request.
- [ ] GA4, Meta and Ads receive one deduplicated confirmed conversion without PII.
- [ ] Consent rejection and withdrawal produce only approved attribution fields and provider behavior.
- [ ] Demo click, form start/error, lead, plan, phone/email and booking events pass QA.
- [ ] Indexing is enabled only after all launch blockers pass.
- [ ] Build, lint, types, unit, integration and E2E tests pass with no critical skip.
- [ ] Applicable dependency vulnerabilities are resolved or formally risk-accepted.
- [ ] Chrome, Firefox, WebKit and one real mobile-device critical journey pass.
- [ ] Lighthouse/axe/manual keyboard, focus, zoom and heading checks pass.
- [ ] Sentry, cron heartbeat and provider alerts are monitored by named owners.
- [ ] Campaign test click is visible from ad platform through CRM lead and sales outcome.

## M. Final Verdict

1. **Is the website ready to receive paid traffic?** No. The primary booking journey is broken, tracking is absent and the deployment is explicitly in preview/noindex mode.
2. **Can every lead be reliably captured and followed up?** Not proven. Local code/tests show a thoughtful capture/outbox design, but live CRM delivery, notification, assignment and retry execution are Blocked.
3. **Can marketing identify which campaign generated each lead?** The form/source can capture allowlisted UTMs, but no live analytics/ad platform receives events; campaign reporting is not operational.
4. **Can the sales team track the lead until demo and closing?** Not verifiable. Source supports CRM upsert and booking update, but CRM stages, ownership and reports were inaccessible; live demo booking fails.
5. **What remains before the project goal is achieved?** Restore booking; switch to verified production configuration; prove the full lead-to-sales handoff; publish legal/contact/pricing information; connect and validate analytics/ads; enable indexing; then obtain real qualified-lead, demo-held and closed-won data for optimization.

### Evidence index and limitations

- Browser measurements: `audit/evidence/live-browser-results.json`
- Fresh live verification and screenshots: `audit/evidence/2026-11-25-chrome.json`, `audit/evidence/2026-11-25-edge.json`, and dated PNGs.
- Consent/tracking: `audit/evidence/live-tracking-results.json`
- Lighthouse: `audit/evidence/lighthouse-mobile.json`, `lighthouse-desktop.json`
- Screenshots: `audit/evidence/live-*.png`
- Browser coverage: installed Chrome and Edge via Playwright. Firefox, WebKit, screen-reader use and physical devices remain **Blocked**.
- Live valid submission and duplicate submission: **Blocked by non-destructive audit rule**; requests were intercepted or not sent.
- CRM/email/calendar account/analytics dashboards: **Blocked by missing access**.
- Real-user performance and conversion rates: **Blocked by missing data**.

**Issue counts:** P0 = 3, P1 = 9, P2 = 12, P3 = 3.
