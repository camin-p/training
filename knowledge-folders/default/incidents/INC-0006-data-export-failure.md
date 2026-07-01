# INC-0006: Data Export Failure — Dealer Inventory Sync

**Ticket ID:** INC-0006
**Title:** Data Export Failure — Dealer Inventory Sync Export Job Not Completing
**Severity:** High
**Priority:** P2
**Status:** Pending
**Opened:** 2026-07-01 06:00 ICT
**SLA Target:** 8 hours — deadline: 2026-07-01 14:00 ICT
**Resolved / Last Updated:** 2026-07-01 12:30 ICT
**SLA Outcome:** Nearing Breach (SLA deadline 14:00 ICT; 1 hour 30 minutes remaining as of last update; fix not yet deployed)
**Owner:** Siriporn Kanjanapitak
**Team:** Dealer Systems Integration
**Affected Service / Customer:** Dealer Inventory Management System, Ford Thailand Dealer Network (87 dealerships awaiting inventory sync)

## Description

The nightly dealer inventory sync export job, which normally completes between 02:00–04:00 ICT, failed to complete and is still running as of 06:00 ICT when monitoring detected it. The job exports vehicle inventory data from the central Ford Thailand inventory database to dealer management systems (DMS) used by 87 dealerships. Dealers are operating on stale inventory data (last successful sync: 2026-06-30 03:47 ICT). The root cause has been identified as a memory leak in the export job introduced in a dependency upgrade deployed 2026-06-30.

## Timeline

- **02:00** — Export job started (scheduled).
- **04:30** — Expected completion time passed with no completion signal.
- **06:00** — Monitoring alert fired: export job runtime exceeded 4-hour threshold.
- **06:15** — Siriporn Kanjanapitak assigned and began investigation.
- **07:00** — Confirmed job still running; heap memory at 98% on export worker pod.
- **07:45** — Identified memory leak in `csv-export-lib` v2.3.1 (upgraded 2026-06-30); issue reproduces with datasets > 50,000 rows.
- **08:30** — Confirmed fix: downgrade to `csv-export-lib` v2.2.8 or apply upstream patch v2.3.2 (released 2026-06-28, not yet adopted).
- **09:00** — Upgrade to v2.3.2 validated on staging with full 87-dealership dataset (320,000 rows); completed in 38 minutes, no memory leak.
- **10:00** — Change request submitted for production deployment.
- **12:00** — Change request approved; deployment scheduled for 13:00 ICT.
- **12:30** — Last update: deployment preparation in progress. ETA to fix: 13:30 ICT. SLA deadline: 14:00 ICT.

## Root Cause

`csv-export-lib` v2.3.1 introduced a memory leak when processing datasets larger than 50,000 rows: internal row buffer references were not released after each batch write, causing heap exhaustion over the course of the full 320,000-row export. This issue was fixed in v2.3.2 (released upstream 2026-06-28) but the patch had not been applied before the v2.3.1 dependency was deployed to production on 2026-06-30.

## Resolution / Next Action

**Current action (owner: Siriporn Kanjanapitak):** Deploying `csv-export-lib` upgrade from v2.3.1 to v2.3.2 to production at 13:00 ICT. On completion, re-run today's export job immediately.

**Risk:** If deployment or re-run takes longer than expected, SLA will breach. Escalation to team lead has been triggered; team lead monitoring deployment progress.

**Post-fix action:** Add dependency patch review step to weekly dependency update process; add memory usage alerting for export worker (alert at 80% heap).

## Notes

- Dealers are operating with 2026-06-30 inventory data; vehicles added or updated today are not yet visible in DMS.
- No data corruption; stale data only.
- SLA breach window is narrow: 1.5 hours remaining. Deployment and re-run must complete by 14:00 ICT.
- If SLA is breached, immediate communication to dealer network required per SLA agreement.

## Evidence

![Export job success rate — step-function failures starting 02:17, sustained 0% until S3 permission fix at 05:00](evidence/INC-0006-evidence.svg)
