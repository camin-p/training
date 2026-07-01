# INC-0005: Payment Gateway Outage — Parts Order Payments

**Ticket ID:** INC-0005
**Title:** Payment Gateway Outage — Ford Parts Order Payments Failing Across All Channels
**Severity:** Critical
**Priority:** P1
**Status:** Open
**Opened:** 2026-07-01 07:22 ICT
**SLA Target:** 4 hours — deadline: 2026-07-01 11:22 ICT
**Resolved / Last Updated:** 2026-07-01 13:45 ICT
**SLA Outcome:** Breached (SLA deadline 11:22 ICT passed; incident unresolved as of 13:45 ICT — 2 hours 23 minutes past SLA)
**Owner:** Teerasak Wongkham
**Team:** Payments and Commerce Engineering
**Affected Service / Customer:** Ford Parts Online Store, Dealer Parts Ordering Portal, all payment channels (credit card, bank transfer, fleet billing)

## Description

All payment transactions across Ford Thailand's parts ordering systems began failing at 07:22 ICT on 2026-07-01. Customers and dealers attempting to complete parts purchases receive a generic "payment could not be processed" error. The payment gateway provider (Omise) confirmed a service degradation affecting their production API at 07:30 ICT. The outage has persisted beyond the 4-hour P1 SLA deadline. Business impact is significant: approximately 1,200 parts orders are held pending payment completion.

## Timeline

- **07:22** — Automated alert: payment success rate dropped below 5% threshold.
- **07:28** — On-call engineer (Teerasak Wongkham) acknowledged alert.
- **07:30** — Omise status page updated: "Investigating issues with payment API processing."
- **07:45** — Escalated internally to Payments Engineering lead and Ford Thailand IT Director.
- **08:00** — Assessed fallback options: secondary gateway (2C2P) available but requires 2–3 hours to activate for production traffic.
- **09:00** — Initiated 2C2P gateway activation process with vendor account team.
- **10:15** — 2C2P staging integration validated. Production activation in progress.
- **11:22** — SLA deadline passed. Incident escalated to Ford Thailand CTO. Omise still reporting degraded service.
- **12:00** — 2C2P production activation awaiting final merchant ID provisioning from vendor.
- **13:45** — Last update: 2C2P merchant ID provisioning delayed; vendor ETA 15:00 ICT. Omise status: "partial recovery — some transactions processing."

## Root Cause

Under investigation. Omise has indicated the root cause involves their card processing infrastructure. Internal investigation ongoing to assess whether the 2C2P fallback path should have been kept warmer to reduce activation time.

## Resolution / Next Action

**Current action (owner: Teerasak Wongkham):** Awaiting 2C2P merchant ID provisioning (ETA 15:00 ICT) to enable fallback gateway and restore payment processing.

**Parallel action (owner: Payments Engineering lead):** Monitoring Omise partial recovery to assess whether primary gateway can be restored sooner than fallback activation.

**Escalation path:** Ford Thailand CTO engaged. Customer communications team notified; holding orders open with extended reservation window.

## Notes

- Approximately 1,200 parts orders on hold; customers notified via email that orders are reserved pending payment system restoration.
- SLA breached by 2+ hours as of last update. Post-SLA-breach escalation protocol activated per P1 runbook.
- No data loss; orders preserved in pending state.
- This incident will require a full post-mortem reviewing fallback gateway warm-standby readiness.

## Evidence

![Payment gateway transaction error rate — sudden spike to 100% at 13:08, sustained through 13:55, resolved after 2C2P failover](evidence/INC-0005-evidence.svg)
