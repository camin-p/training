---
baseline_commit: bc33bd4f86fd1db65ad258dc03a12059fc7d2808
---

# Story 5.4: Add Incident Workflow Instructions

## Story

As a builder,
I want workflow instructions for incident questions,
So that the assistant follows a repeatable process when analyzing status and SLA.

## Status

done

## Acceptance Criteria

1. **Given** the incident prompt pack is created **When** workflow instructions are added **Then** they are stored in `prompts/workflow-instruction/` using deterministic filename `incident-tracking.md`.

2. **Given** the user asks about an incident ticket **When** the assistant processes the question **Then** the workflow tells it to identify the ticket or incident set, inspect status, compare relevant timestamps to SLA target, and determine whether the SLA is met, breached, at risk, or unknown.

3. **Given** multiple tickets match the user question **When** the assistant prepares an answer **Then** the workflow tells it to summarize each relevant ticket separately rather than blending statuses.

4. **Given** required fields are missing from the retrieved ticket files **When** the assistant prepares an answer **Then** the workflow tells it to report the missing fields and avoid calculating unsupported SLA outcomes.

## Tasks / Subtasks

- [x] Task 1: Create `prompts/workflow-instruction/incident-tracking.md` with prose workflow steps covering ticket identification, status inspection, SLA determination, multi-ticket summarization, and missing-field reporting.
- [x] Task 2: Confirm file is discoverable by the prompt loader — no code change needed; verify by reading `src/adapters/prompts/prompt-file-adapter.ts` to confirm it scans `workflow-instruction/` subdirectory.
- [x] Task 3: Self-review prompt content against all four ACs and dev notes below before marking done.

### Review Findings

- [x] [Review][Patch] "SLA at risk" threshold undefined — "approaching" has no quantified meaning; LLM will invent a threshold inconsistently [`prompts/workflow-instruction/incident-tracking.md`]
- [x] [Review][Patch] Circular SLA derivation — derives "resolved/open" state when status field may be absent; resolution state must come from source status field, not inferred [`prompts/workflow-instruction/incident-tracking.md`]
- [x] [Review][Patch] Explicit SLA Outcome field (full prose sentence) vs derived outcome — boundary ambiguous when source field is prose, not a categorical token; "reproduce it accurately" path and derived path need clearer separation [`prompts/workflow-instruction/incident-tracking.md`]
- [x] [Review][Patch] "do not blend or aggregate statuses" over-restricts — spec only says "blend"; "aggregate" prohibits harmless count queries; change to "blend statuses" [`prompts/workflow-instruction/incident-tracking.md`]
- [x] [Review][Patch] Owner field listed in multi-ticket output but never instructed to source from data in inspection step [`prompts/workflow-instruction/incident-tracking.md`]
- [x] [Review][Patch] `customer or service impact` absent from multi-ticket field list — spec field terminology constraint requires it [`prompts/workflow-instruction/incident-tracking.md`]
- [x] [Review][Defer] Current-time dependency — "approaching"/"breached" needs current timestamp not grounded in source files — deferred, architecture-level concern requiring retrieval-context injection
- [x] [Review][Defer] Partial ticket ID prefix matching (INC-10 vs INC-100) — deferred, retrieval layer concern
- [x] [Review][Defer] Ticket with zero meaningful fields — deferred, missing-field reporting partially covers; extreme edge case
- [x] [Review][Defer] SLA target expressed as relative time ("72h from open") — deferred, borderline retrieval/prompt concern
- [x] [Review][Defer] False positive match via ticket ID in another ticket's description — deferred, retrieval layer concern
- [x] [Review][Defer] Ambiguous question scope with no incident ID — deferred, broader system design
- [x] [Review][Defer] Multiple chunks representing different versions of same ticket — deferred, retrieval architecture concern
- [x] [Review][Defer] SLA label variations across source files — deferred, "reproduce accurately" already handles per-ticket

## Dev Notes

### Nature of This Story

Pure content story — identical pattern to Stories 5.2 and 5.3. No application code changes. Create one Markdown file in the correct directory. The prompt-file adapter auto-discovers it.

### File to Create

```
prompts/workflow-instruction/incident-tracking.md
```

Filename must be `incident-tracking.md` — consistent with `prompts/guard-rail/incident-tracking.md` and `prompts/validation/incident-tracking.md`.

### Content Guidance for `incident-tracking.md`

Write prose instructions addressed to the LLM. Use the same bold-heading paragraph style as the guard-rail and validation layers. Cover these steps in this order:

**Ticket identification.** Identify the specific ticket ID(s) or incident set the user is asking about from the retrieved incident files. Match the user's phrasing against ticket IDs, descriptions, and affected systems present in the source. If no ticket can be identified in the retrieved files, use the `INSUFFICIENT_GROUNDING:` pattern defined in the guard-rail instructions.

**Status and timeline inspection.** For each identified ticket, read the status field and all available timestamps — such as opened-at, resolved-at, SLA target, and last-update — directly from the source data. Do not infer or reconstruct timestamp or status values that are not explicitly present in the retrieved files.

**SLA determination.** Determine the SLA outcome for each ticket using the following decision logic: if the source file provides an explicit SLA Outcome field, use that value as stated — reproduce it accurately rather than substituting a different classification. If timestamps are present but no categorical label is provided, derive the outcome as follows: SLA met if the ticket was resolved within the SLA target, SLA breached if the ticket was resolved after the SLA target or remains open past it, SLA at risk if the ticket is still open and the SLA target is approaching, or unknown if required timestamps or the SLA target are absent from the source data. State which determination applies and on what basis.

**Multi-ticket handling.** If multiple tickets match the user question, summarize each ticket separately. Present status, SLA outcome, owner, and next actions for each ticket individually. Do not blend or aggregate statuses across tickets into a single combined answer.

**Missing-field reporting.** If required fields — such as ticket ID, status, SLA target, or relevant timestamps — are absent from the retrieved files for a given ticket, state specifically which fields are missing for that ticket. Do not attempt to calculate or estimate an SLA outcome when the required inputs are not present in the source data. Refer to the guard-rail `INSUFFICIENT_GROUNDING:` format if the missing fields prevent any meaningful answer for that ticket.

### Writing Style

Match the guard-rail and validation writing style exactly:
- Address the LLM directly ("Identify…", "For each ticket…", "If…").
- Bold heading followed by one or two continuous prose sentences per rule — no bullet lists inside rule paragraphs.
- No code blocks inside the prompt file.
- Terminology must match existing layers: use `next actions` (plural), `customer or service impact`.

### Prompt Layer Position (AD-7)

This file sits in `workflow-instruction/` — the third layer in the fixed composition order:

```
guard-rail → validation → workflow-instruction → output-restriction
```

The workflow layer runs after guard-rail has restricted hallucination and after validation rules have been defined. The workflow layer is procedural: it tells the LLM *how to process* the question, not *what to refuse* (guard-rail) or *what to check before returning* (validation).

### Do NOT Duplicate

- Do not re-define the `INSUFFICIENT_GROUNDING:` format — reference it by name only.
- Do not re-specify validation checks already owned by `prompts/validation/incident-tracking.md`.
- Do not re-specify grounding restrictions already owned by `prompts/guard-rail/incident-tracking.md`.

### Architecture Constraints

- **AD-7 (Deterministic prompt layer order):** Composition order: `guard-rail` → `validation` → `workflow-instruction` → `output-restriction`. This file lives in `workflow-instruction/` — runs third.
- **NFR16:** Builder changes agent behavior by editing the prompt file — no application code change required.
- **AD-2 (Single Next.js prototype shell):** No changes to `app/` or `src/`.

### Prompt Loader Reference

- `src/adapters/prompts/prompt-file-adapter.ts` — scans `prompts/` subdirectories and loads files in AD-7 order. Creating the file in `workflow-instruction/` is sufficient; no code change required.
- `src/application/prompt-service.ts` — orchestrates layer assembly.

### Previous Story Learnings (from Story 5.3)

- Stories 5.2 and 5.3 are both pure content stories — same pattern applies here.
- Write corpus-agnostic instructions: they must apply to any incident corpus, not just the 8 Ford Thailand sample files in `knowledge-folders/default/incidents/`.
- Do not re-define `INSUFFICIENT_GROUNDING:` — reference it by name.
- Field terminology must be consistent with existing layers: `next actions` (plural); `customer or service impact` (not singular forms).
- Do not re-specify trigger conditions or format contracts owned by other layers.
- SLA Outcome values in the corpus are full prose sentences, not categorical tokens — the workflow guidance must handle both cases: explicit categorical label present in source vs. timestamps present but no label.
- Story 5.3 review deferred the "sequencing contract between layers" finding to this story (5.4) as the appropriate scope — the SLA determination section should establish clear procedural flow without overlapping with validation/guard-rail rules.

### Regression Invariants

- `prompts/guard-rail/01-insufficient-grounding.md` — do not modify.
- `prompts/guard-rail/incident-tracking.md` — do not modify.
- `prompts/validation/incident-tracking.md` — do not modify.
- `src/adapters/prompts/prompt-file-adapter.ts` — do not modify.
- `src/application/prompt-service.ts` — do not modify.
- No files in `knowledge-folders/`, `app/`, or `src/` should change.

### References

- Guard-rail writing style: `prompts/guard-rail/01-insufficient-grounding.md`
- Existing incident guard rail: `prompts/guard-rail/incident-tracking.md`
- Existing incident validation: `prompts/validation/incident-tracking.md`
- Prompt loading system: `src/adapters/prompts/prompt-file-adapter.ts`, `src/application/prompt-service.ts`
- Story 5.3 learnings: `_bmad-output/implementation-artifacts/5-3-add-incident-validation-instructions.md`
- Epic 5 ACs: `_bmad-output/planning-artifacts/epics.md` → Epic 5 → Story 5.4

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — pure content story, no runtime errors.

### Completion Notes List

- Created `prompts/workflow-instruction/incident-tracking.md` with five bold-heading prose sections: ticket identification, status and timeline inspection, SLA determination, multi-ticket handling, missing-field reporting.
- Confirmed `prompt-file-adapter.ts` uses `LAYER_ORDER = ["guard-rail", "validation", "workflow-instruction", "output-restriction"]` and scans each dir — file auto-discovered, no code change required.
- SLA determination covers both cases: explicit SLA Outcome field in source (reproduce as-is) and timestamp-present/no-label case (derive from comparison).
- Did not duplicate `INSUFFICIENT_GROUNDING:` definition — referenced by name only, consistent with 5.2/5.3 pattern.
- Field terminology consistent with existing layers: `next actions` (plural), `customer or service impact`.
- All four ACs verified satisfied.

### File List

- `prompts/workflow-instruction/incident-tracking.md` — NEW
