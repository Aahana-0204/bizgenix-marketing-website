# Cal.com demo booking

The Get CRM popup offers the configured presenters, captures contact details and consent, then opens the selected host's inline Cal.com booker. Returning to the presenter step after saving details reuses the same enquiry. Calendar slots, time review, and appointment submission belong to Cal.com. The landing page waits for a persisted, signed webhook before showing a confirmation.

## Presenter and application setup

1. For each of the one to four approved presenters, connect their calendar in Cal.com. Choose the calendars to check for conflicts and the calendar on which bookings are created. Create a dedicated, free, individual demo event type for each presenter. Confirm the event link, numerical event type ID, organizer email and approved display name. Use matching availability, duration, notice, buffer and time-zone policies.
2. On each event type, keep the booking flow inside the embed. Disable custom success redirects. Prefill and lock the guest email where supported so the confirmed attendee matches the website enquiry. Avoid duplicate required contact questions. Test this behavior in the actual embed.
3. In the deployment environment set `SCHEDULING_PROVIDER=calcom` and copy the one-presenter `CALCOM_PRESENTERS` value from `.env.example`. It is set to Shivam and event type `8074109`, using `shivam-chakwa-wyamec/getcrm-demo`. To add presenters, append approved objects with unique `id`, `name`, numerical `eventTypeId`, and `calLink` values. Each presenter must also have a unique organizer `email` or `organizerUsername`. Set `role` to the approved public title if available. It defaults to “Demo presenter”. Rebuild the landing page after changing the list. Keep the database, CRM and outbox configuration enabled. The direct Google Calendar flow remains available with `SCHEDULING_PROVIDER=google`.
4. Configure an event-scoped webhook at `https://getcrm.bizgenix.ai/api/webhooks/calcom`. Set `CALCOM_WEBHOOK_SECRET` to a fresh, random value on the server and enter the same value in Cal.com’s webhook Secret field. Store it in the server environment and your team’s secret manager. Subscribe to booking created, requested, rescheduled, cancelled and rejected. If the account offers a separate confirmation trigger, enable it too. Keep the standard payload with `eventTypeId`, organizer username and email, attendees, UID, metadata and reschedule linkage. Use a private test destination and a separate secret for staging.

## Email ownership

Use Cal.com's built-in attendee and organizer confirmations and calendar invitations. For Shivam’s event, keep the existing **24-hour guest reminder** active. Check for conflicting default reminders, duplicate workflows and notification suppression settings before adding any workflow. The app sends no Cal.com booking confirmation or reminder to the guest or selected presenter. Any configured internal qualifier alert goes only to a distinct qualifier address.

## Before opening production bookings

- In an approved staging booking, verify that a busy block removes that presenter's slot, changing presenter changes the calendar, and confirmation stays in the popup.
- Check one initial invite/confirmation and the configured reminders in both inboxes. Reschedule and cancel from Cal.com. Check that the old UID is cancelled, the new UID is recorded, and webhook redelivery leaves one active booking and one initial conversion.
- Verify the CRM adapter against the real contract. Check booking UID, status, date, time, end time, timezone and presenter against the lead and its campaign fields. Verify the assignment and test Meta browser/server deduplication against the same initial booking UID.
- Check webhook delivery and the persisted booking against the provider event. Separate an enquiry or pending approval from a confirmed appointment. Do not use live guests, calendars or credentials for automated tests.
