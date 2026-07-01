# INC-0007: Dashboard Load Failure — Service Advisor Workboard

**Ticket ID:** INC-0007
**Title:** Dashboard Load Failure — Service Advisor Workboard Returning 500 Errors
**Severity:** High
**Priority:** P2
**Status:** Open
**Opened:** 2026-07-01 08:15 ICT
**SLA Target:** 8 hours — deadline: 2026-07-01 16:15 ICT
**Resolved / Last Updated:** 2026-07-01 11:00 ICT
**SLA Outcome:** At Risk (SLA deadline 16:15 ICT; 5 hours 15 minutes remaining as of last update; root cause not yet fully confirmed)
**Owner:** Prasert Namwong
**Team:** Workshop Operations Engineering
**Affected Service / Customer:** Service Advisor Workboard Application, Ford Authorized Service Centers (service advisors at 12 service centers unable to access daily workboard)

## Description

Service advisors at 12 Ford authorized service centers began reporting that the Service Advisor Workboard application was returning HTTP 500 errors when loading the daily jobs view at 08:15 ICT. The workboard is used to manage vehicle service appointments, job card assignments, and bay utilization throughout the day. Service advisors are currently using paper-based fallback procedures but this impacts service throughput and reporting accuracy. Investigation is ongoing; a backend API dependency appears to be involved but the exact failure point has not been confirmed.

## Timeline

- **08:15** — First 500 error reports from service advisors at Chiang Mai and Bangkok service centers.
- **08:30** — Monitoring alert confirmed: workboard API error rate at 87%.
- **08:40** — Prasert Namwong assigned and began investigation.
- **09:00** — Confirmed 500 errors originate in the `/api/workboard/daily-jobs` endpoint.
- **09:30** — Stack trace shows `NullPointerException` in `WorkboardService.buildJobSummary()` when processing appointments with `vehicle_arrival_status = null`.
- **10:00** — Identified that a new `vehicle_arrival_status` column was added by a migration deployed at 07:45 ICT; existing appointment records have `null` values for this column.
- **10:30** — Possible fixes identified: (a) add null guard in `buildJobSummary()`, (b) backfill `vehicle_arrival_status` with default value `not_arrived` for existing records, or (c) both. Discussing approach with team lead.
- **11:00** — Last update: approach (c) — null guard + backfill — approved. Implementation in progress. ETA for fix deployment: 13:00 ICT.

## Root Cause

Under investigation, but likely cause: migration `20260701_add_vehicle_arrival_status.sql` added a `vehicle_arrival_status` column without a default value or NOT NULL constraint, leaving 8,400 existing appointment records with `null`. The `WorkboardService.buildJobSummary()` method was not updated to handle null values before the migration was deployed.

## Resolution / Next Action

**Current action (owner: Prasert Namwong):** Implementing null guard in `WorkboardService.buildJobSummary()` and backfill migration to set `vehicle_arrival_status = 'not_arrived'` for all existing null records. Target deployment: 13:00 ICT, 3+ hours before SLA deadline.

**Risk assessment:** SLA currently at risk but resolution is expected before deadline if deployment proceeds without complications. If fix is delayed past 14:00 ICT, SLA breach becomes likely.

**Escalation:** Team lead monitoring. Service center managers notified; paper fallback procedures active.

## Notes

- 12 service centers affected; approximately 85 service advisors unable to use digital workboard.
- No appointment data loss; appointments are intact in the database.
- Paper fallback is operational but slower and incompatible with real-time reporting.
- SLA classification: P2 requires resolution within 8 hours. Currently at risk with 5+ hours remaining.

## Evidence

![Dashboard API 5xx error rate — spike to 95% at 10:09, gradual recovery after CDN cache purge at 11:15](evidence/INC-0007-evidence.svg)
