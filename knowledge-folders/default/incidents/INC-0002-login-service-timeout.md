# INC-0002: Login Service Timeout — Internal Portal

**Ticket ID:** INC-0002
**Title:** Login Service Timeout — Internal Dealer Portal Authentication Failures
**Severity:** High
**Priority:** P2
**Status:** Resolved
**Opened:** 2026-06-18 14:32 ICT
**SLA Target:** 8 hours — deadline: 2026-06-18 22:32 ICT
**Resolved / Last Updated:** 2026-06-18 17:05 ICT
**SLA Outcome:** Met (resolved 5 hours 27 minutes inside SLA target)
**Owner:** Apinya Chanthorn
**Team:** Identity and Access Management (IAM)
**Affected Service / Customer:** Internal Dealer Portal, Ford Thailand Dealer Network (approximately 240 active sessions affected)

## Description

The internal dealer portal began logging authentication failures at 14:32 ICT when the IAM login service started returning HTTP 504 Gateway Timeout errors. Users attempting to log in received a generic "service unavailable" error. Sessions that were already authenticated remained active. The issue was traced to a misconfigured keep-alive timeout on the upstream identity provider proxy that was set lower than the OIDC token exchange round-trip time.

## Timeline

- **14:32** — First user-reported login failures received via helpdesk channel.
- **14:38** — Monitoring alert triggered: login service 5xx rate exceeded 20%.
- **14:45** — Apinya Chanthorn assigned and began investigation.
- **15:10** — Identified 504 errors originating from the NGINX proxy layer in front of the OIDC provider.
- **15:40** — Confirmed proxy `keepalive_timeout` was set to 10s; OIDC token exchange averages 12–15s under load.
- **16:20** — Configuration change prepared: `keepalive_timeout` increased to 65s, `proxy_read_timeout` increased to 90s.
- **16:55** — Deployment to staging validated; no regressions.
- **17:00** — Configuration deployed to production.
- **17:05** — Login service returned to normal. 504 rate dropped to 0%. Incident resolved.

## Root Cause

NGINX proxy `keepalive_timeout` (10s) was shorter than the OIDC provider token exchange latency (12–15s) under normal load. A recent infrastructure change had reset the NGINX configuration to defaults without preserving the previously tuned timeout values.

## Resolution / Next Action

- Increased NGINX `keepalive_timeout` to 65s and `proxy_read_timeout` to 90s on the IAM proxy tier.
- Added infrastructure change checklist item: "verify NGINX timeout values after any proxy configuration reset."
- Added synthetic login transaction monitor to catch authentication timeouts proactively (target: alert within 2 minutes of sustained failures).

## Notes

- Existing authenticated sessions were unaffected; only new login attempts failed.
- SLA classification: P2 requires resolution within 8 hours. Resolved in 2 hours 33 minutes.
- Post-incident review completed 2026-06-19; findings added to infrastructure runbook.

## Evidence

![Login API P95 response time — spike to 8000ms timeout, recovery after NGINX keepalive fix](evidence/INC-0002-evidence.svg)
