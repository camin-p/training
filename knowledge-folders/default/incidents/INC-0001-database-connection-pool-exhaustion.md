# INC-0001: Database Connection Pool Exhaustion

**Ticket ID:** INC-0001
**Title:** Database Connection Pool Exhaustion — Order Processing Service
**Severity:** Critical
**Priority:** P1
**Status:** Resolved
**Opened:** 2026-06-15 09:14 ICT
**SLA Target:** 4 hours — deadline: 2026-06-15 13:14 ICT
**Resolved / Last Updated:** 2026-06-15 11:47 ICT
**SLA Outcome:** Met (resolved 1 hour 27 minutes inside SLA target)
**Owner:** Nattapong Srisuk
**Team:** Platform Engineering
**Affected Service / Customer:** Order Processing Service, Ford Parts Catalog API

## Description

The Order Processing Service began throwing `connection pool exhausted` errors at 09:14 ICT, causing order submission failures for all dealership users accessing the Ford Parts Catalog API. The root cause was a sudden spike in concurrent order requests from three regional dealership portals following a scheduled promotion campaign launch, which exhausted the configured maximum pool size of 20 connections.

## Timeline

- **09:14** — Automated alert fired: Order Processing Service error rate exceeded 15% threshold.
- **09:19** — On-call engineer (Nattapong Srisuk) acknowledged the alert.
- **09:27** — Identified `HikariPool-1 - Connection is not available, request timed out after 30000ms` in application logs.
- **09:45** — Temporary mitigation: restarted Order Processing Service pods to flush idle connections.
- **09:51** — Service partially recovered; error rate dropped to 3%.
- **10:30** — Root cause confirmed: pool max-size of 20 insufficient for concurrent promotion traffic.
- **11:20** — Pool configuration updated: max-size increased from 20 to 60; connection timeout tuned from 30s to 10s.
- **11:35** — Deployment completed to production. Error rate dropped to 0%.
- **11:47** — Incident resolved and confirmed stable. SLA met.

## Root Cause

HikariCP connection pool max-size (20) was set during initial service configuration and had not been reviewed after traffic growth from regional portal rollouts. The promotion campaign tripled concurrent requests, exhausting the pool within seconds of launch.

## Resolution / Next Action

- Increased HikariCP `maximumPoolSize` from 20 to 60 in `application-prod.yaml`.
- Reduced `connectionTimeout` from 30,000 ms to 10,000 ms to fail faster and shed load cleanly.
- Added a Grafana alert for pool utilization exceeding 75% to provide early warning before exhaustion.
- Post-incident review scheduled for 2026-06-17 to evaluate auto-scaling policies.

## Notes

- Related ticket: INC-0010 (promotion campaign load testing gap — post-mortem action item).
- No data loss occurred; order submissions failed with a user-visible error and customers were able to retry successfully after recovery.
- SLA classification: P1 requires resolution within 4 hours. Resolved in 2 hours 33 minutes.

## Evidence

![Connection Pool Usage — monitoring chart showing exhaustion spike at 09:14 and recovery after config fix at 11:20](evidence/INC-0001-evidence.svg)
