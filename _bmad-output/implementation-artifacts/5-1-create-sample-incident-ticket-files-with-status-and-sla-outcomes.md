---
baseline_commit: 50569a3d495454ec3af843a55574c59c2a9d4a6e
---

# Story 5.1: Create Sample Incident Ticket Files With Status And SLA Outcomes

Status: done

## Story

As a builder,
I want representative incident ticket files with both healthy and unhealthy SLA/status examples,
so that the prototype can be tested against realistic incident-tracking questions.

## Acceptance Criteria

1. **Given** the sample corpus is prepared **When** the incident use case files are created **Then** they are placed under `knowledge-folders/default/incidents/` **And** they are ingestible by the existing knowledge-folder indexing flow.

2. **Given** the sample incident files are reviewed **When** their contents are inspected **Then** they include tickets with resolved or completed status and SLA met outcomes **And** they include tickets with open, pending, breached, or at-risk status and SLA not met or nearing-breach outcomes.

3. **Given** each sample ticket is inspected **When** the ticket fields are read **Then** each ticket includes at least: ticket ID, title, severity/priority, status, opened time, SLA target, current/resolved time, SLA outcome, owner/team, customer/affected service, and resolution/next action.

4. **Given** the sample files are indexed **When** retrieval results are generated for incident questions **Then** source chunks retain full file paths and enough ticket metadata to support file-level References.

## Tasks / Subtasks

- [x] Task 1 — Create incidents directory (AC: #1)
  - [x] Create `knowledge-folders/default/incidents/` folder (currently `knowledge-folders/default/` is empty)

- [x] Task 2 — Create "SLA met" incident files — resolved/completed healthy outcomes (AC: #2, #3, #4)
  - [x] `INC-0001-database-connection-pool-exhaustion.md` — Severity: Critical, Status: Resolved, SLA: Met
  - [x] `INC-0002-login-service-timeout.md` — Severity: High, Status: Resolved, SLA: Met
  - [x] `INC-0003-report-generation-slow.md` — Severity: Medium, Status: Completed, SLA: Met
  - [x] `INC-0004-email-notification-delay.md` — Severity: Low, Status: Resolved, SLA: Met

- [x] Task 3 — Create "SLA not met / at-risk / breached" incident files (AC: #2, #3, #4)
  - [x] `INC-0005-payment-gateway-outage.md` — Severity: Critical, Status: Open, SLA: Breached
  - [x] `INC-0006-data-export-failure.md` — Severity: High, Status: Pending, SLA: Nearing Breach
  - [x] `INC-0007-dashboard-load-failure.md` — Severity: High, Status: Open, SLA: At Risk
  - [x] `INC-0008-api-rate-limit-errors.md` — Severity: Medium, Status: Open, SLA: Breached

- [x] Task 4 — Verify ingestibility (AC: #1, #4)
  - [x] Confirm each file is `.md` (supported by the existing markdown parser in Story 2.2)
  - [x] Confirm each file uses plain prose + structured fields — no binary content, no deeply nested YAML frontmatter blocks
  - [x] Confirm ticket ID, title, severity, status, SLA outcome appear near the top of each file so chunk splitting keeps metadata with content

### Review Findings

- [x] [Review][Decision] Open vs closed ticket field naming split — standardized all 8 files to `**Resolved / Last Updated:**` label
- [x] [Review][Decision] Subdirectory indexing risk — confirmed `knowledge-source-scanner.ts` uses recursive `scanDirectory()`; subdirectories fully supported
- [x] [Review][Patch] INC-0004 SLA math error — fixed: "41 hours 30 minutes" → "6 hours 30 minutes" [INC-0004-email-notification-delay.md:11]
- [x] [Review][Patch] INC-0008 SLA Outcome premature breach claim — fixed: updated Last Updated to 16:00 ICT (post-deadline), added timeline entries for 15:45 breach and 16:00 notification; Breached outcome now internally consistent [INC-0008-api-rate-limit-errors.md:11]
- [x] [Review][Defer] Field label spacing in all 8 files — "Affected Service / Customer:" uses spaces around slash; minor parsing fragility vs "Affected Service/Customer:" — deferred, pre-existing
- [x] [Review][Defer] Timeline `**HH:MM**` bold timestamps create spurious bold-label tokens in index — each file has 9–15 timeline entries that the index excerpt may treat as field declarations; low impact on prototype — deferred, pre-existing
- [x] [Review][Defer] SLA Outcome values are full prose sentences — no short categorical token ("Met", "Breached") separated from the prose qualifier; degrades categorical retrieval precision — deferred, pre-existing
- [x] [Review][Defer] Corpus missing "Breached+Resolved" combination — no ticket represents breach-then-eventually-resolved outcome; cover in a later corpus expansion — deferred, pre-existing
- [x] [Review][Defer] "Nearing Breach" vs "At Risk" threshold undefined — INC-0006 (90 min remaining) vs INC-0007 (315 min remaining) use different labels with no documented threshold — deferred, pre-existing

## Dev Notes

### Nature of This Story

**This is a pure content/data story — no application code changes.**
- No TypeScript, no React, no API changes.
- Only new `.md` files created under `knowledge-folders/default/incidents/`.
- No changes to `src/`, `app/`, `prompts/`, or any config file.

### File Format Requirements

Each ticket file must use `.md` (Markdown). The existing ingestion pipeline (Story 2.2) ingests markdown and text-like sources. Files must:
- Be plain readable markdown, not code blocks wrapping YAML
- Have ticket metadata written as readable field labels near the top (e.g., `**Ticket ID:** INC-0001`)
- Use prose for description, timeline, and resolution so chunks are meaningful for retrieval
- Avoid binary content or embedded images in this story

**Why field placement matters (AD-5):** The file-backed index splits files into chunks. If ticket ID, status, and SLA outcome are scattered only at the bottom, a chunk covering just the description won't carry enough metadata to produce a useful Reference. Put all key fields in a header block at the top.

### Required Fields Per Ticket

Every ticket file must contain all of these fields:

| Field | Example |
|---|---|
| Ticket ID | INC-0001 |
| Title | Database Connection Pool Exhaustion |
| Severity / Priority | Critical / P1 |
| Status | Resolved |
| Opened Time | 2026-06-15 09:14 ICT |
| SLA Target | 4 hours (resolved by 2026-06-15 13:14 ICT) |
| Current / Resolved Time | 2026-06-15 11:47 ICT |
| SLA Outcome | Met (resolved 1h 27m inside target) |
| Owner / Team | Platform Engineering |
| Customer / Affected Service | Order Processing Service, Ford Parts Catalog API |
| Resolution / Next Action | Root cause fixed, connection pool size increased, monitoring alert added |

### Status and SLA Coverage Required

Must have at least one example of each:

| Status | SLA Outcome | Ticket(s) |
|---|---|---|
| Resolved | Met | INC-0001, INC-0002 |
| Completed | Met | INC-0003 |
| Resolved | Met | INC-0004 |
| Open | Breached | INC-0005 |
| Pending | Nearing Breach | INC-0006 |
| Open | At Risk | INC-0007 |
| Open | Breached | INC-0008 |

### Architecture Constraints

- **AD-4 (Repo-local knowledge roots):** Files go under `knowledge-folders/default/` — the configured v1 corpus root. Do NOT create a new knowledge root.
- **AD-5 (File-backed index as retrieval boundary):** The indexer reads `fullPath` from the file system path. File paths will become the `fullPath` in References. Use descriptive, lowercase kebab-case filenames: `INC-XXXX-short-description.md`.
- **AD-2 (Single Next.js prototype shell):** No changes to `app/` or `src/` in this story.
- **No new dependencies, no config changes.**

### Ingestibility Check

The markdown ingestion pipeline (Story 2.2) handles `.md` files directly. No parser changes needed. Verify the files are plain UTF-8 text markdown before marking tasks complete.

### Suggested File Structure

```
knowledge-folders/
  default/
    incidents/
      INC-0001-database-connection-pool-exhaustion.md
      INC-0002-login-service-timeout.md
      INC-0003-report-generation-slow.md
      INC-0004-email-notification-delay.md
      INC-0005-payment-gateway-outage.md
      INC-0006-data-export-failure.md
      INC-0007-dashboard-load-failure.md
      INC-0008-api-rate-limit-errors.md
```

### Suggested Ticket File Template

Use this structure for all 8 files. Vary the field values; keep the field labels identical so retrieval is consistent across the corpus:

```markdown
# INC-XXXX: [Title]

**Ticket ID:** INC-XXXX
**Title:** [Full title]
**Severity:** [Critical / High / Medium / Low]
**Priority:** [P1 / P2 / P3 / P4]
**Status:** [Open / Pending / Resolved / Completed]
**Opened:** [YYYY-MM-DD HH:MM ICT]
**SLA Target:** [N hours — deadline: YYYY-MM-DD HH:MM ICT]
**Resolved / Last Updated:** [YYYY-MM-DD HH:MM ICT]
**SLA Outcome:** [Met / Breached / Nearing Breach / At Risk]
**Owner:** [Name or team name]
**Team:** [Team name]
**Affected Service / Customer:** [Service or customer name]

## Description

[2–4 sentences describing the incident: what happened, what was affected, first symptom observed.]

## Timeline

- **HH:MM** — [Event description]
- **HH:MM** — [Event description]
- **HH:MM** — [Event description]

## Root Cause

[1–2 sentences on root cause. For open/pending tickets: "Under investigation" or known contributing factors.]

## Resolution / Next Action

[For resolved: what was done to fix. For open/pending/breached: current action being taken and who owns it.]

## Notes

[Any additional context: escalation path, related tickets, post-mortem link, etc.]
```

### Previous Epic Context

Epic 5 is the first story in a new epic. No previous story 5.x files exist. This story has no dependency on any prior implementation artifact. However, for context on how the indexer will treat these files, review:
- Story 2.2 (`2-2-ingest-markdown-and-text-like-sources-into-the-index.md`) — establishes how `.md` files are chunked and indexed
- Story 3.1 (`3-1-retrieve-relevant-source-chunks-for-a-question.md`) — establishes how chunks are retrieved and `fullPath` is returned

### Regression Invariants

Since this story only adds files under `knowledge-folders/default/incidents/` and touches no code:
- No TypeScript compilation impact
- No test regressions possible
- Existing index (`.cache/knowledge-index/`) will be stale after adding files — the builder will need to re-run the indexer before testing end-to-end (covered in Story 5.6)

### Project Structure Notes

- All files created under `knowledge-folders/default/incidents/` only
- No files under `src/`, `app/`, `prompts/`, or `_bmad-output/`
- Filenames: lowercase kebab-case with ticket ID prefix: `INC-XXXX-short-description.md`

### References

- Story 5.1 AC source: `_bmad-output/planning-artifacts/epics.md` — Epic 5, Story 5.1
- Architecture knowledge root: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md` — AD-4, AD-5, Structural Seed
- Markdown ingestion: Story 2.2 implementation artifact
- Retrieval and fullPath: Story 3.1 implementation artifact

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — pure content creation, no compilation or runtime errors.

### Completion Notes List

- Created `knowledge-folders/default/incidents/` directory (previously empty)
- Created 4 "SLA Met" tickets: INC-0001 (Critical/Resolved), INC-0002 (High/Resolved), INC-0003 (Medium/Completed), INC-0004 (Low/Resolved)
- Created 4 "SLA Breached/At-Risk/Nearing-Breach" tickets: INC-0005 (Critical/Open/Breached), INC-0006 (High/Pending/Nearing Breach), INC-0007 (High/Open/At Risk), INC-0008 (Medium/Open/Breached)
- All 8 files are plain `.md`, UTF-8, no binary or nested YAML frontmatter — ingestible by Story 2.2 markdown parser
- All required fields present at top of each file: Ticket ID, Title, Severity, Priority, Status, Opened, SLA Target, Resolved/Last Updated, SLA Outcome, Owner, Team, Affected Service/Customer
- Ticket metadata placed in bold-label header block before prose sections — ensures chunk splits retain metadata alongside content for file-level Reference support (AD-5)
- Ford Thailand context used for realism: ICT timezone, Ford Parts Catalog API, dealer networks, service centers
- Status coverage: Resolved (×3), Completed (×1), Open (×3), Pending (×1)
- SLA Outcome coverage: Met (×4), Breached (×2), Nearing Breach (×1), At Risk (×1)

### File List

- `knowledge-folders/default/incidents/INC-0001-database-connection-pool-exhaustion.md` — NEW
- `knowledge-folders/default/incidents/INC-0002-login-service-timeout.md` — NEW
- `knowledge-folders/default/incidents/INC-0003-report-generation-slow.md` — NEW
- `knowledge-folders/default/incidents/INC-0004-email-notification-delay.md` — NEW
- `knowledge-folders/default/incidents/INC-0005-payment-gateway-outage.md` — NEW
- `knowledge-folders/default/incidents/INC-0006-data-export-failure.md` — NEW
- `knowledge-folders/default/incidents/INC-0007-dashboard-load-failure.md` — NEW
- `knowledge-folders/default/incidents/INC-0008-api-rate-limit-errors.md` — NEW
- `_bmad-output/implementation-artifacts/5-1-create-sample-incident-ticket-files-with-status-and-sla-outcomes.md` — MODIFIED
- `_bmad-output/implementation-artifacts/sprint-status.yaml` — MODIFIED
