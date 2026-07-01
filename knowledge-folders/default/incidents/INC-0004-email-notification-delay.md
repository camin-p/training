# INC-0004: Email Notification Delay — Service Appointment Confirmations

**Ticket ID:** INC-0004
**Title:** Email Notification Delay — Service Appointment Confirmation Emails Not Delivered Promptly
**Severity:** Low
**Priority:** P4
**Status:** Resolved
**Opened:** 2026-06-22 08:50 ICT
**SLA Target:** 48 hours — deadline: 2026-06-24 08:50 ICT
**Resolved / Last Updated:** 2026-06-22 15:20 ICT
**SLA Outcome:** Met (resolved 6 hours 30 minutes inside SLA target)
**Owner:** Waranya Thongdee
**Team:** Customer Notifications Team
**Affected Service / Customer:** Service Appointment System, Ford Authorized Service Centers (customer-facing confirmation emails)

## Description

Customers booking service appointments through the Ford Thailand service portal reported that confirmation emails were arriving 2–4 hours after booking instead of within 5 minutes. The booking system itself worked correctly; appointments were created and visible in the service center management system. Only the email delivery was delayed. Investigation identified a misconfigured retry backoff in the notification queue worker that was causing messages to sit in a delay queue instead of being processed immediately.

## Timeline

- **08:50** — Customer complaint received by service center staff; escalated to helpdesk.
- **09:10** — Helpdesk confirmed pattern: all emails since 06:00 ICT had been delayed.
- **09:30** — Waranya Thongdee assigned and began investigation of notification queue.
- **10:15** — Found 847 messages stuck in the `email-delayed` queue with exponential backoff set to `base_delay=7200s` (2 hours) instead of `60s`.
- **10:45** — Traced root cause to a configuration deployment at 05:45 ICT that introduced a typo: `base_delay_seconds: 7200` instead of `base_delay_seconds: 60`.
- **11:30** — Configuration corrected and deployed to staging; verified messages process immediately.
- **13:00** — Fix deployed to production. Queue worker configuration updated.
- **13:15** — Backlogged messages began processing; 847 queued emails delivered within 20 minutes.
- **15:20** — All backlogged emails confirmed delivered. New bookings confirmed delivering within 30 seconds. Incident resolved.

## Root Cause

A configuration deployment at 05:45 ICT introduced a typo in the notification queue worker configuration file (`notification-worker.yaml`): `base_delay_seconds` was set to `7200` (2 hours) instead of the intended `60` (1 minute). No automated validation checked the value was within an acceptable range before deployment.

## Resolution / Next Action

- Corrected `base_delay_seconds` to `60` in `notification-worker.yaml` and deployed to production.
- Reprocessed 847 backlogged messages from the `email-delayed` queue.
- Added configuration schema validation for `base_delay_seconds`: must be between 1 and 300 seconds; deployment pipeline will reject out-of-range values.
- Added monitoring alert: if `email-delayed` queue depth exceeds 50 messages, alert on-call immediately.

## Notes

- No appointments were missed; delays were cosmetic (customers received late confirmation but appointments were correctly scheduled).
- SLA classification: P4 requires resolution within 48 hours. Resolved in 6 hours 30 minutes.
- 847 customers received delayed confirmation emails; all were delivered before end of business day.

## Evidence

![Email queue depth — steady backlog growth to 4800 messages, cleared after worker config fix at 17:00](evidence/INC-0004-evidence.svg)
