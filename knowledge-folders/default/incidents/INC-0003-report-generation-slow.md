# INC-0003: Report Generation Slow — Monthly Sales Dashboard

**Ticket ID:** INC-0003
**Title:** Report Generation Slow — Monthly Sales Dashboard Exceeding Acceptable Load Times
**Severity:** Medium
**Priority:** P3
**Status:** Completed
**Opened:** 2026-06-20 10:05 ICT
**SLA Target:** 24 hours — deadline: 2026-06-21 10:05 ICT
**Resolved / Last Updated:** 2026-06-20 18:30 ICT
**SLA Outcome:** Met (resolved 15 hours 35 minutes inside SLA target)
**Owner:** Kritsana Phaiboon
**Team:** Data and Analytics Engineering
**Affected Service / Customer:** Monthly Sales Dashboard, Regional Sales Managers (Ford Thailand, 18 users)

## Description

Regional sales managers reported that the monthly sales dashboard was taking 45–90 seconds to generate reports, compared to the usual 5–8 seconds. The degradation affected all report types (unit sales, revenue, service appointments). No errors were returned; reports eventually loaded but the delay was causing workflow disruption for managers running end-of-month reconciliation. Investigation revealed that a new database index had been accidentally dropped during a routine schema migration the previous night.

## Timeline

- **10:05** — First complaint received via Slack from regional sales manager.
- **10:15** — Helpdesk ticket raised; assigned to Data and Analytics Engineering.
- **10:45** — Kritsana Phaiboon began investigation; confirmed slow query times via database monitoring.
- **11:30** — Identified missing composite index on `sales_transactions(region_id, transaction_date, status)` in query execution plan.
- **12:00** — Reviewed migration history; confirmed index was inadvertently omitted from rollback script in migration `20260619_schema_v2.sql`.
- **14:00** — Index recreated on staging; report generation time returned to 4.2s average. No data integrity issues found.
- **17:45** — Change window approved; index recreation deployed to production.
- **18:15** — Index build completed on production (large table; took 30 minutes to build with minimal lock).
- **18:30** — Report generation confirmed at 4.8s average. Incident closed.

## Root Cause

Migration script `20260619_schema_v2.sql` included a `DROP INDEX` statement in its rollback section that was mistakenly included in the forward migration path. The composite index `idx_sales_txn_region_date_status` was dropped, causing full table scans on the 14-million-row `sales_transactions` table for all dashboard queries.

## Resolution / Next Action

- Recreated index `idx_sales_txn_region_date_status` on `sales_transactions(region_id, transaction_date, status)`.
- Updated migration review checklist to require explicit review of `DROP INDEX` statements before approval.
- Added automated query performance regression test to CI pipeline: if any query plan for dashboard reports changes to a full table scan, the pipeline will fail.

## Notes

- No data was lost or corrupted; this was a pure performance degradation incident.
- SLA classification: P3 requires resolution within 24 hours. Resolved in 8 hours 25 minutes.
- 18 affected users; none reported data discrepancies.

## Evidence

![Report query duration p95 — gradual climb to 115s peak, drop to normal after index recreation](evidence/INC-0003-evidence.svg)
