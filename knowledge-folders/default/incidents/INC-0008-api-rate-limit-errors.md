# INC-0008: API Rate Limit Errors — Vehicle Lookup Integration

**Ticket ID:** INC-0008
**Title:** API Rate Limit Errors — Vehicle VIN Lookup Integration Returning 429 Responses
**Severity:** Medium
**Priority:** P3
**Status:** Open
**Opened:** 2026-06-30 15:45 ICT
**SLA Target:** 24 hours — deadline: 2026-07-01 15:45 ICT
**Resolved / Last Updated:** 2026-07-01 16:00 ICT
**SLA Outcome:** Breached (SLA deadline 2026-07-01 15:45 ICT passed; incident unresolved as of 16:00 ICT)
**Owner:** Monthon Rattanapruk
**Team:** Vehicle Data Integration
**Affected Service / Customer:** Vehicle VIN Lookup Service, Service Parts Identification Workflow, Warranty Claims Processing (partial degradation — fallback to manual VIN entry active)

## Description

The vehicle VIN lookup integration with Ford's central vehicle data API has been returning HTTP 429 (Too Many Requests) errors since 15:45 ICT on 2026-06-30. When VIN lookup fails, service advisors and parts staff fall back to manual VIN entry, which is slower and more error-prone. Warranty claims processing is partially affected as automatic VIN validation is unavailable. The issue was caused by a batch data re-sync job that was inadvertently sharing the same API quota bucket as the real-time VIN lookup service, exhausting the daily rate limit.

## Timeline

- **15:45 (2026-06-30)** — First 429 errors detected in VIN lookup service logs.
- **16:00** — Automated alert fired: VIN lookup API error rate exceeded 30%.
- **16:20** — Monthon Rattanapruk assigned and began investigation.
- **17:00** — Confirmed 429 responses from Ford central vehicle data API.
- **17:30** — Identified batch re-sync job (run at 14:00 ICT daily) had consumed 89,000 of the 100,000 daily API call quota; real-time lookups exhausted the remaining quota.
- **18:00** — Requested quota increase from Ford Global IT (ticket submitted). Expected response: 1–2 business days.
- **18:30** — Temporary mitigation: suspended non-critical batch re-sync job for today; real-time lookups resumed on remaining quota (~11,000 calls).
- **19:00** — Real-time VIN lookups partially restored (working until daily quota resets at 00:00 ICT).
- **00:00 (2026-07-01)** — Daily quota reset. VIN lookups working normally.
- **06:00** — Batch re-sync job ran again at scheduled time, consuming quota. 429 errors resumed.
- **08:00** — Batch job suspended again as temporary measure.
- **10:00** — Quota increase request pending with Ford Global IT. Permanent fix (separate API credentials for batch vs. real-time) in design. ETA unknown pending quota approval.
- **15:45** — SLA deadline reached. P3 SLA breached. Incident still open; fix not yet deployed.
- **16:00** — SLA breach notification sent to service owner (Vehicle Data Integration Manager). Incident remains open pending vendor response.

## Root Cause

The batch vehicle data re-sync job and the real-time VIN lookup service both authenticate using the same API credentials, sharing a single daily quota of 100,000 calls. When the batch job was expanded to re-sync a larger dataset (following a data quality audit on 2026-06-28), it began consuming the majority of the daily quota before real-time lookups could use it.

## Resolution / Next Action

**Short-term (active):** Batch re-sync job suspended during business hours (06:00–20:00 ICT) to preserve quota for real-time use. Manual fallback remains active.

**Medium-term (pending):** Awaiting Ford Global IT approval of quota increase request (ticket #FGI-20260630-447). If approved, batch and real-time services will share an expanded quota.

**Long-term (in design):** Separate API credentials for batch and real-time services to prevent quota contention. Estimated implementation: 3–5 business days after quota approval.

**SLA status:** Breached on 2026-07-01 15:45 ICT. P3 SLA breach requires next-business-day escalation notice to service owner.

## Notes

- Manual VIN entry fallback is operational; service continuity maintained at reduced efficiency.
- Warranty claims processing is delayed (manual VIN validation required) but not blocked.
- SLA classification: P3 requires resolution within 24 hours. Breached due to external dependency (Ford Global IT quota approval).
- Root cause documentation complete; post-mortem will cover quota governance for shared API credentials.

## Evidence

![API 429 rate limit responses — 3 burst waves peaking at 490/min, resolved after rate limit configuration tuned at 10:05](evidence/INC-0008-evidence.svg)
