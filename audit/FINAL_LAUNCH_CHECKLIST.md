# Bizgenix CRM Final Launch Checklist

Launch owner: __________ Date: __________ Release: __________

Audit baseline, 25 November 2026. **NO-GO** until the campaign gates are verified. Live availability returned 503, preview markers were present and downstream CRM receipt was blocked for verification.

## P0 conversion path

- [ ] Both Google Calendar hosts are connected.
- [ ] Live availability returns bookable slots.
- [ ] A controlled visitor books a slot successfully.
- [ ] The correct host calendar event and visitor invitation arrive.
- [ ] Unavailable scheduling offers a staffed contact route and clear next step.
- [ ] The lead is persisted once with a stable ID.
- [ ] The same lead appears in the real CRM with source and UTMs.
- [ ] Sales owner and follow-up due date are assigned.
- [ ] Email notification arrives with usable details.
- [ ] A forced CRM/email failure retries through the outbox and alerts an owner.

## Production, legal and trust

- [ ] `APP_ENV=production` and all production validation checks pass.
- [ ] Preview TODO text is absent.
- [ ] Privacy Policy and Terms are approved and return HTTP 200.
- [ ] Contact email and phone are visible and staffed.
- [ ] Consent text links to the correct policy.
- [ ] Retention/deletion/withdrawal procedure has a named owner.
- [ ] Prices show INR 50,000 / INR 1,00,000 / INR 1,50,000 plus GST as approved.
- [ ] Inclusions, integrations, onboarding, training and support terms are accurate.
- [ ] All testimonials, screenshots and claims are verified and approved.

## Tracking and reporting

- [ ] One approved GTM container loads only after consent.
- [ ] Rejection produces no GA4, Ads or Meta request.
- [ ] Lead, click and hashed matching identifiers follow the approved allowlist on acceptance, rejection and withdrawal.
- [ ] Page, CTA, form start/error, lead, plan and booking events pass QA.
- [ ] GA4 DebugView receives each event once without PII.
- [ ] Meta Test Events receives the approved deduplicated event once.
- [ ] Google Ads diagnostics receives the confirmed booking conversion once.
- [ ] CRM stores UTM source/medium/campaign/content/term and click IDs as approved.
- [ ] Marketing can trace a test campaign from click to CRM lead.
- [ ] Sales can report Contacted, Demo, Proposal, Won and Lost.

## SEO, performance and accessibility

- [ ] `robots.txt` allows the approved public pages.
- [ ] No live `noindex` header or meta remains.
- [ ] Sitemap includes the canonical final-domain URL.
- [ ] Title, description, canonical, OG and Twitter previews are approved.
- [ ] Approved transparent logo displays in live header and footer with the CRM label.
- [ ] Lighthouse SEO crawlability passes.
- [ ] Median mobile TBT is below the accepted launch budget.
- [ ] Heading hierarchy is sequential.
- [ ] Keyboard, focus, error announcement, 200% zoom and touch targets pass manually.
- [ ] Critical flow passes Chrome, Firefox, WebKit and one real mobile device.

## Engineering and operations

- [ ] Build, lint, type-check, unit, integration and E2E suites pass.
- [ ] No critical integration test is skipped.
- [ ] Applicable high/moderate dependency advisories are fixed or risk-accepted.
- [ ] Production HSTS and approved CSP are present.
- [ ] Sentry/error monitoring is connected and redacts PII.
- [ ] Cron heartbeat and outbox failures alert named owners.
- [ ] Rollback procedure and deployment owner are documented.
- [ ] Paid campaign remains paused until every P0 item and launch sign-off is checked.

Final decision: [ ] GO [ ] CONDITIONAL GO [ ] NO-GO  
Management: __________ Marketing: __________ Sales: __________ Engineering: __________
