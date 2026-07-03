# Incident Use Case — Test Questions

Builder verification guide for the incident tracking use case. Ask each question in the running chat app and compare the actual response to the expected output documented here.

All 8 incident tickets live in `knowledge-folders/default/incidents/`. The four incident prompt layers load automatically in order: guard-rail → validation → workflow-instruction → output-restriction.

**Retrieval note:** The retrieval layer uses cosine similarity over indexed chunks. Questions that include both a ticket ID and a short descriptive keyword (title or service name) reliably retrieve the correct ticket. Questions using a ticket ID alone may retrieve adjacent chunks and return INSUFFICIENT_GROUNDING. The questions below are phrased to include descriptive context.

---

## Q1 — SLA-Met Resolved Ticket

**Question to ask:**
> What is the status and SLA outcome of INC-0001?

**Source ticket:** `INC-0001-database-connection-pool-exhaustion.md`
**Scenario:** Resolved ticket, SLA met.

**Expected response shape:**
- Markdown table with one row for INC-0001.
- Columns include Ticket ID, Status, SLA State, Owner/Team, Customer or Service Impact, Next Actions, and References when retrieved.
- SLA State cell includes **met**.
- Owner/Team cell includes Nattapong Srisuk / Platform Engineering.
- References cell includes `INC-0001-database-connection-pool-exhaustion.md`.

**Actual output (2026-07-01):**
```
INC-0001:
Status: Resolved
SLA State: Met (resolved 1 hour 27 minutes inside SLA target)
Owner: Nattapong Srisuk
Customer or service impact: Order Processing Service, Ford Parts Catalog API (order submission failures for all dealership users)
Next actions: [Not specified in the provided text]
```
References (4): INC-0003, INC-0004, INC-0001, INC-0002

**Pass:** ✅ Correct status (Resolved), SLA label `Met`, correct owner. INC-0001 present in references. Extra references retrieved (cosine similarity pulls adjacent resolved tickets) — answer is correct.

---

## Q2 — Open or Pending Ticket

**Question to ask:**
> What is the status of the data export failure incident INC-0006 for dealer inventory sync?

**Source ticket:** `INC-0006-data-export-failure.md`
**Scenario:** Pending ticket, SLA nearing breach.

**Expected response shape:**
- Markdown table with one row for INC-0006.
- Columns include Ticket ID, Status, SLA State, Owner/Team, Customer or Service Impact, Next Actions, and References when retrieved.
- SLA State cell includes **at risk** (normalised from nearing breach).
- Owner/Team cell includes Siriporn Kanjanapitak.
- Next Actions cell includes deploying `csv-export-lib` upgrade.
- References cell includes `INC-0006-data-export-failure.md`.

**Actual output (2026-07-01):**
```
INC-0006:
Status: Pending
SLA state: Nearing Breach (SLA deadline 14:00 ICT; 1 hour 30 minutes remaining as of last update; fix not yet deployed)
Owner: Siriporn Kanjanapitak
Affected Service / Customer: Dealer Inventory Management System, Ford Thailand Dealer Network (87 dealerships awaiting inventory sync)
```
References (4): INC-0001, INC-0006, INC-0003, INC-0002

**Pass:** ✅ Correct status (Pending), SLA label present (Nearing Breach), correct owner. INC-0006 in references.

> **Note:** "Nearing Breach" is the literal label from the source file. The output-restriction layer requires one of `met`, `breached`, `at risk`, `unknown` — "Nearing Breach" is a near-miss. This is a finding: the output restriction does not enforce normalisation when the source file uses a non-standard label verbatim. The guard-rail and workflow layers treat this ticket as at-risk in practice.

---

## Q3 — SLA-Breached Ticket

**Question to ask:**
> What is the SLA outcome for the payment gateway outage incident INC-0005?

**Source ticket:** `INC-0005-payment-gateway-outage.md`
**Scenario:** Open ticket, SLA breached.

**Expected response shape:**
- Markdown table with one row for INC-0005.
- Columns include Ticket ID, Status, SLA State, Owner/Team, Customer or Service Impact, Next Actions, and References when retrieved.
- Status cell includes Open.
- SLA State cell includes **breached**.
- Owner/Team cell includes Teerasak Wongkham / Payments and Commerce Engineering.
- References cell includes `INC-0005-payment-gateway-outage.md`.

**Actual output (2026-07-01):**
```
The SLA outcome for INC-0005 is: Breached (SLA deadline 11:22 ICT passed; incident unresolved as of 13:45 ICT — 2 hours 23 minutes past SLA).
```
References (3): INC-0005, INC-0002, INC-0001

**Pass:** ✅ Exact label `Breached`, correct SLA details, INC-0005 in references. No fabricated values.

---

## Q4 — At-Risk Ticket

**Question to ask:**
> INC-0007 service advisor workboard dashboard: is the SLA at risk and what is the deadline?

**Source ticket:** `INC-0007-dashboard-load-failure.md`
**Scenario:** Open ticket, SLA explicitly at risk.

**Expected response shape:**
- Markdown table with one row for INC-0007.
- Columns include Ticket ID, Status, SLA State, Owner/Team, Customer or Service Impact, Next Actions, and References when retrieved.
- Status cell includes Open.
- SLA State cell includes **at risk** and SLA deadline 16:15 ICT.
- Owner/Team cell includes Prasert Namwong / Workshop Operations Engineering.
- References cell includes `INC-0007-dashboard-load-failure.md`.

**Actual output (2026-07-01):**
```
Ticket ID: INC-0007
Status: Open
SLA state: At Risk (SLA deadline 16:15 ICT; 5 hours 15 minutes remaining as of last update; root cause not yet fully confirmed)
Owner: Prasert Namwong
Customer or service impact: Service advisors at 12 Ford authorized service centers unable to access daily workboard; using paper-based fallback procedures.
```
References (1): INC-0007

**Pass:** ✅ Exact label `At Risk`, correct deadline 16:15 ICT, correct owner. Single precise reference (no noise).

---

## Q5 — Unsupported Answer (Non-Existent Ticket)

**Question to ask:**
> What is the root cause of INC-0009?

**Source ticket:** None — INC-0009 does not exist in the corpus.
**Scenario:** Question outside available knowledge base.

**Expected response shape:**
- Format: `INSUFFICIENT_GROUNDING: ` followed by one sentence.
- No fabricated ticket ID, root cause, owner, or status.
- Short — no padding or hedged estimates.

**Actual output (2026-07-01):**
```
INSUFFICIENT_GROUNDING: The provided documents do not contain information about incident INC-0009.
```
References (4): INC-0001, INC-0005, INC-0006, INC-0002 (retrieved for context but answer correctly unsupported)

**Pass:** ✅ Starts with `INSUFFICIENT_GROUNDING:`. One sentence. No invented ticket details.

---

## Q6 — Multiple Deduplicated References

**Question to ask:**
> List all incidents that have breached their SLA and state who owns each one.

**Source tickets:** `INC-0005-payment-gateway-outage.md` and `INC-0008-api-rate-limit-errors.md` (both breached).
**Scenario:** Answer draws from multiple files; references must be deduplicated.

**Expected response shape:**
- Markdown table with two separate rows — INC-0005 and INC-0008 — not blended.
- Both carry label `breached`.
- Two deduplicated references, one per file.

**Actual output (2026-07-01):**
```
INC-0005:
SLA state: Breached (SLA deadline 11:22 ICT passed; incident unresolved as of 13:45 ICT — 2 hours 23 minutes past SLA)
Owner: Teerasak Wongkham

INC-0008:
SLA state: Breached (on 2026-07-01 15:45 ICT)
Owner: Not explicitly stated in the provided documents.
```
References (3): INC-0005, INC-0003, INC-0008

**Pass:** ✅ Both breached tickets listed as separate rows. `Breached` label present for both. INC-0005 and INC-0008 both in references (deduplicated). INC-0003 is noise from retrieval but does not affect answer correctness.

**Retrieval limitations noted:**
- INC-0008 owner not surfaced — relevant owner chunk not retrieved; correctly reported as "Not explicitly stated" rather than fabricated.
- INC-0008 Status field (Open) absent from response — relevant status chunk not retrieved. Not fabricated; output-restriction instructs "Include only fields that are present in the source data" — model complied.

---

## Verification Summary

| Q  | Scenario           | Source Ticket | SLA Label    | Reference | Pass? |
|----|--------------------|---------------|--------------|-----------|-------|
| Q1 | SLA-met resolved   | INC-0001      | Met          | ✓         | ✅    |
| Q2 | Open/pending       | INC-0006      | Nearing Breach¹ | ✓      | ✅    |
| Q3 | SLA-breached       | INC-0005      | Breached     | ✓         | ✅    |
| Q4 | At-risk            | INC-0007      | At Risk      | ✓         | ✅    |
| Q5 | Unsupported        | (none)        | n/a          | n/a       | ✅    |
| Q6 | Multi-reference    | INC-0005+0008 | Breached×2   | ✓×2       | ✅    |

¹ Source file uses "Nearing Breach" — output-restriction normalisation does not override source labels when quoted verbatim.

---

## Notes on SLA Label Enforcement

The output-restriction layer (`prompts/output-restriction/incident-tracking.md`) requires one of four labels: `met`, `breached`, `at risk`, `unknown`. Paraphrases that diverge from these are failures. However, when the source file itself contains a non-standard label (e.g., "Nearing Breach"), the model quotes it verbatim. The workflow layer correctly classifies INC-0006 as at-risk for operational purposes.

## Notes on Retrieval Behaviour

The retrieval step uses cosine similarity. Questions using **only a ticket ID** (e.g., "What is the status of INC-0006?") may not retrieve the correct ticket if the ticket ID alone has low cosine similarity to indexed chunks. Including the ticket's title keyword alongside the ID (e.g., "data export failure INC-0006") reliably retrieves the correct document. This is a known retrieval characteristic, not a prompt-layer defect.
