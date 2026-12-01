# Bizgenix CRM Test Matrix

Refreshed 25 November 2026. `Passed locally` covers preview-environment production compilation and Playwright using the installed Chrome, synthetic data and simulated service responses. `Blocked` means missing access, devices or authorization for a state-changing test. Lighthouse rows refer to the 23 November baseline.

| 25 Nov verification                                                 | Environment                             | Result                         | Evidence                                                                                                                 |
| ------------------------------------------------------------------- | --------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Landing and logo load                                               | Chrome 158, 10 viewport sizes           | Passed layout, Partial release | `evidence/2026-11-25-chrome.json` and corresponding viewport PNGs. Live JPG differs from workspace PNG.                  |
| Phone landscape 844x390                                             | Chrome 158                              | Passed layout                  | `evidence/2026-11-25-844x390.png`                                                                                        |
| Phone and desktop viewport                                          | Edge 158, 390x844 and 1366x768          | Partial                        | No overflow, booking 503. `evidence/2026-11-25-edge.json`.                                                               |
| All three plan-card buttons                                         | Chrome and Edge                         | Passed                         | Each opens an enquiry dialog.                                                                                            |
| Blank and malformed contact details                                 | Chrome and Edge                         | Passed                         | Six blank-field messages. Malformed email and phone rejected.                                                            |
| Slow and failed lead request                                        | Chrome and Edge, intercepted            | Passed                         | Submit disabled during a delayed 503. The error was visible and entered values were retained.                            |
| Get Started target and UTM                                          | Chrome and Edge, navigation intercepted | Partial                        | Attempts `https://crm.bizgenix.ai/register` with the test campaign parameter. Registration completion is Blocked.        |
| Public routes                                                       | Chrome request context                  | Partial                        | Home, robots, sitemap, health and setup return 200. Unknown URL returns 404. Robots disallows all and sitemap is empty.  |
| Fresh consent acceptance and rejection                              | Chrome and Edge                         | Partial                        | Test UTM cookie appears after acceptance only. Analytics/ad requests absent in the observed window.                      |
| Slot success, taken slot, ambiguous retry, dedupe, keyboard and axe | Local preview build                     | Passed                         | `npm.cmd run test:e2e -- --config audit/playwright.audit.config.ts` returned 27 passed and one intentional desktop skip. |
| Keyboard FAQ and browser history                                    | Chrome and Edge                         | Passed                         | Enter toggles FAQ. Features and Plans anchors support Back/Forward. Reload returns 200 and retains consent.              |
| Explicit 200% zoom                                                  | Live                                    | Blocked                        | Dedicated 200% zoom case was not completed.                                                                              |
| Keyboard on physical phone and screen reader                        | Live                                    | Blocked                        | Physical devices and assistive technology unavailable.                                                                   |

| Area           | Scenario                                        | Environment                  | Result                | Evidence / Notes                                            |
| -------------- | ----------------------------------------------- | ---------------------------- | --------------------- | ----------------------------------------------------------- |
| Build          | Production compile                              | Local                        | Passed                | Next 16.4.2; 17 routes                                      |
| Static quality | ESLint                                          | Local                        | Passed                | Exit 0                                                      |
| Types          | Strict TypeScript                               | Local                        | Passed                | Exit 0                                                      |
| Unit/contract  | Validation, origin, CRM mapper, Google, webhook | Local                        | Passed                | 49/49                                                       |
| Formatting     | Prettier check                                  | Local                        | Failed                | 116 files                                                   |
| Persistence    | PostgreSQL integration/concurrency              | Local                        | Blocked               | 2 tests skipped, no TEST_DATABASE_URL                       |
| E2E            | Full Chromium desktop/mobile suite              | Local production build       | Passed                | 27 passed, 1 intentional skip                               |
| Landing        | HTTP load/canonical/metadata                    | Live                         | Passed                | HTTP 200; canonical correct                                 |
| Responsive     | 320x568                                         | Live Chromium                | Passed layout         | No horizontal overflow                                      |
| Responsive     | 360x800                                         | Live Chromium                | Passed layout         | No horizontal overflow                                      |
| Responsive     | 390x844                                         | Live Chromium                | Partial               | Layout passed; demo unavailable                             |
| Responsive     | 412x915                                         | Live Chromium                | Passed layout         | No horizontal overflow                                      |
| Responsive     | 768x1024                                        | Live Chromium                | Passed layout         | No horizontal overflow                                      |
| Responsive     | 1024x768                                        | Live Chromium                | Passed layout         | No horizontal overflow                                      |
| Responsive     | 1366x768                                        | Live Chromium                | Passed layout         | No horizontal overflow                                      |
| Responsive     | 1440x900                                        | Live Chromium                | Passed layout         | No horizontal overflow                                      |
| Responsive     | 1920x1080                                       | Live Chromium                | Passed layout         | No horizontal overflow                                      |
| Mobile menu    | Open, navigate, close                           | Live Chromium                | Passed                | Accessible navigation visible                               |
| CTA            | Book Free Demo opens dialog                     | Live Chromium                | Partial               | Dialog works; availability 503                              |
| CTA            | Get Started redirect                            | Local E2E                    | Passed technically    | Destination-domain decision required                        |
| Form           | Empty plan submit                               | Live, API intercepted        | Passed validation     | Six field/consent errors shown                              |
| Form           | Malformed email/phone/short company             | Live, API intercepted        | Passed validation     | Invalid values retained; dialog open                        |
| Form           | Valid plan submission                           | Local mocked API             | Passed locally        | Live downstream Blocked                                     |
| Form           | API 503 preserves values and retry              | Local mocked API             | Passed                | Alert and entered details retained                          |
| Form           | Loading/disabled state                          | Source/local                 | Passed                | `isSubmitting` disables submit                              |
| Form           | Rapid duplicate identity                        | Local API                    | Passed                | Same leadId/eventId                                         |
| Form           | Live duplicate submission                       | Live                         | Blocked               | No production records created during audit                  |
| Form           | Very long values                                | Unit/schema                  | Passed                | 120/2000 limits                                             |
| Form           | Special/XSS-like text                           | Live validation, intercepted | Partial               | React safe rendering; server exploitation not attempted     |
| Spam           | Honeypot                                        | Unit/source                  | Passed                | Non-empty website rejected                                  |
| Rate limit     | Distributed production behavior                 | Live                         | Blocked               | Upstash access absent                                       |
| Booking        | Available slot then success                     | Local mocked providers       | Passed                | Confirmed UI                                                |
| Booking        | Taken slot 409 and retry                        | Local mocked providers       | Passed                | Alternative host/time retry                                 |
| Booking        | Ambiguous 503 retry same slot                   | Local mocked providers       | Passed                | Same request replayed                                       |
| Booking        | Live availability                               | Live                         | Failed                | HTTP 503 host reconnect required                            |
| API security   | Wrong Origin                                    | Local API                    | Passed                | HTTP 403                                                    |
| API security   | Invalid booking capability                      | Local API                    | Passed                | HTTP 401                                                    |
| API security   | Unauthenticated cron/webhook                    | Local API                    | Passed                | 401 or safe 503                                             |
| Consent        | Default denied                                  | Live                         | Passed                | dataLayer default denied                                    |
| Consent        | Reject deletes attribution cookies              | Local E2E                    | Passed                | Storage choice rejected                                     |
| Consent        | Accept + UTM persistence                        | Live                         | Passed client-side    | consent_granted + allowlisted UTMs                          |
| Tracking       | GTM/GA4/Meta/Ads delivery                       | Live                         | Failed                | Zero platform requests                                      |
| Tracking       | generate_lead once only/no PII                  | Local E2E                    | Passed                | Mocked accepted API                                         |
| Accessibility  | axe WCAG 2.2 AA rules                           | Local                        | Passed                | No violations in tested states                              |
| Accessibility  | Lighthouse                                      | Live                         | Partial               | 98; heading order failure                                   |
| Accessibility  | Keyboard dialog/Escape/focus                    | Local                        | Passed                | Trigger focus restored                                      |
| Accessibility  | Screen reader                                   | Live                         | Blocked               | No assistive technology available                           |
| SEO            | title/description/canonical/OG/Twitter          | Live                         | Passed                | Present and consistent                                      |
| SEO            | crawlability/robots/sitemap                     | Live                         | Failed                | noindex, disallow all, empty sitemap                        |
| 404            | Direct unknown URL                              | Live                         | Passed                | HTTP 404 branded recovery                                   |
| Performance    | Lighthouse mobile                               | Live lab                     | Partial               | 93 performance; TBT 320ms                                   |
| Performance    | Lighthouse desktop                              | Live lab                     | Partial               | 93 performance; TBT 220ms                                   |
| Performance    | Field CWV/CrUX                                  | Production data              | Blocked               | No RUM/CrUX access                                          |
| Security       | HTTPS/mixed content                             | Live                         | Passed in tested load | HTTPS; no failed/mixed requests                             |
| Security       | Headers                                         | Live                         | Partial               | CSP/nosniff/frame/referrer/permissions present; HSTS absent |
| Security       | Dependency audit                                | npm lockfile/registry        | Failed                | 3 high and 6 moderate package entries on 25 November        |
| Browser        | Firefox/WebKit/Safari                           | Live                         | Blocked               | Not configured/available                                    |
| CRM            | Real record, assignment, stages                 | External                     | Blocked               | No credentials/dashboard                                    |
| Email          | Provider delivered and inbox receipt            | External                     | Blocked               | No Resend/inbox access                                      |
| Monitoring     | Sentry/outbox/cron alerts                       | External                     | Blocked               | No dashboard/log access                                     |
