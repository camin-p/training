---
baseline_commit: 42ce3191b8bf5b77d23e4a68823713d3bdd5da48
---

# Story 5.5: Add Incident Output Restriction Instructions

## Story

As a builder,
I want output restrictions for incident answers,
so that responses are concise, structured, and easy to verify.

## Status

done

## Acceptance Criteria

**Given** the incident prompt pack is created
**When** output restriction instructions are added
**Then** they are stored in `prompts/output-restriction/` using a deterministic filename such as `incident-tracking.md`.

**Given** the assistant answers an incident-status question
**When** the answer is rendered
**Then** the answer uses a compact structure with ticket ID, status, SLA state, owner or team, next action, and References when available.

**Given** the assistant answers an SLA question
**When** the answer includes SLA interpretation
**Then** it explicitly labels the SLA state as met, breached, at risk, or unknown.

**Given** the assistant cannot confirm the answer from available files
**When** it returns an unsupported answer
**Then** the output restriction requires a short unsupported response and avoids fabricated ticket summaries.

## Tasks / Subtasks

- [x] Create `prompts/output-restriction/incident-tracking.md`
  - [x] Write compact answer structure section (ticket ID, status, SLA state, owner or team, next action, References)
  - [x] Write SLA state labeling section (met / breached / at risk / unknown — explicit labels required)
  - [x] Write unsupported answer format section (short, use INSUFFICIENT_GROUNDING, no fabricated summaries)
  - [x] Verify no duplication with guard-rail, validation, or workflow layers
- [x] Verify prompt-file-adapter auto-discovers `output-restriction/incident-tracking.md` without code changes
- [x] Verify all 4 ACs satisfied

### Review Findings

- [x] [Review][Patch] Missing `customer or service impact` in compact answer structure field list [prompts/output-restriction/incident-tracking.md:3] — workflow-instruction requires it for multi-ticket; Dev Notes mandate terminology consistency; added between "owner or team" and "next actions". Fixed.

## Dev Notes

### Nature of This Story

Pure content story — create one new markdown file. No changes to application code, knowledge files, or other prompt files. The `prompt-file-adapter.ts` auto-discovers files by folder; the new file is picked up automatically.

### File to Create

```
prompts/output-restriction/incident-tracking.md
```

Filename must be `incident-tracking.md` — consistent with all other incident prompt layers:
- `prompts/guard-rail/incident-tracking.md`
- `prompts/validation/incident-tracking.md`
- `prompts/workflow-instruction/incident-tracking.md`

### Prompt Layer Position (AD-7)

This file sits in `output-restriction/` — the **fourth and final layer** in the fixed composition order:

```
guard-rail → validation → workflow-instruction → output-restriction
```

The output-restriction layer runs last. Its role is to constrain *how* the answer is formatted and *how long* it is — not what to refuse (guard-rail), not what to check before returning (validation), not how to process the question (workflow). Every instruction here must be about output shape, not logic or policy.

### Content Guidance for `incident-tracking.md`

Write **three bold-heading prose sections** using the same writing style as the other incident layers (see `prompts/workflow-instruction/incident-tracking.md` for reference). Suggested headings:

**Compact answer structure.**
For each incident ticket covered in the answer, present the following fields in this order:
- Ticket ID
- Status
- SLA state (using an explicit label — see SLA labeling section below)
- Owner or team
- Next action(s)
- References (when available from the retrieved source)

Each ticket should be a self-contained block. Do not blend information from multiple tickets into a combined narrative. Omit fields only when the source data does not contain them; do not omit fields that are present.

**SLA state labeling.**
Every answer that discusses SLA compliance must include an explicit SLA state label: **met**, **breached**, **at risk**, or **unknown**. Do not use paraphrases or qualitative descriptions in place of these labels. Reproduce the label that the workflow layer determined; do not re-derive it here. If the source contains a full prose SLA Outcome field, the label must still be present and consistent with that prose — the prose may follow the label as a parenthetical if useful.

**Unsupported answer format.**
When the answer cannot be grounded in the retrieved files, the response must be short. Use the `INSUFFICIENT_GROUNDING:` format defined in the guard-rail instructions. Do not pad the response with a partial ticket summary, contextual background, or hedged estimates. A single sentence explaining which detail is unavailable is sufficient. Do not fabricate ticket IDs, owner names, team names, SLA values, or status values in an unsupported answer.

### Writing Style

- Prose instructions under bold headings — same pattern as `prompts/workflow-instruction/incident-tracking.md`.
- No bullet lists inside the file itself (the story uses bullets for planning; the prompt file uses prose).
- Corpus-agnostic: instructions apply to any incident corpus, not only the Ford Thailand sample tickets in `knowledge-folders/default/incidents/`.
- Consistent terminology: `next actions` (plural), `customer or service impact` (match existing layers).

### Do NOT Duplicate

- Do not re-define `INSUFFICIENT_GROUNDING:` — reference it by name only.
- Do not re-specify validation checks owned by `prompts/validation/incident-tracking.md`.
- Do not re-specify grounding restrictions owned by `prompts/guard-rail/incident-tracking.md`.
- Do not re-specify the SLA determination logic owned by `prompts/workflow-instruction/incident-tracking.md`.
- The output-restriction layer controls format and length only — policy and logic belong to earlier layers.

### Architecture Constraints

- `prompt-file-adapter.ts` uses `LAYER_ORDER = ["guard-rail", "validation", "workflow-instruction", "output-restriction"]` and scans each directory for `.md` files — the new file is auto-discovered, no code change required.
- The `prompts/output-restriction/` directory already exists (`.gitkeep` present).
- No changes to `src/`, `app/`, or `knowledge-folders/`.

### Prompt Loader Reference

- `src/adapters/prompts/prompt-file-adapter.ts` — auto-discovers by layer directory
- `src/application/prompt-service.ts` — loads layers in `LAYER_ORDER` sequence

### Previous Story Learnings (from Story 5.4)

- Stories 5.2–5.4 are all pure content stories — same pattern applies here: one new file, no code changes.
- Bold-heading prose sections with no bullet lists inside the prompt file itself.
- Do not re-define `INSUFFICIENT_GROUNDING:` — this was correctly handled in all prior stories.
- SLA state values are: met, breached, at risk, unknown — must match terminology established in workflow and validation layers.
- Story 5.4 confirmed `LAYER_ORDER` includes `output-restriction` as the 4th element — the folder is already wired; only the content file is missing.
- Field terminology must be consistent: `next actions` (plural), `customer or service impact`.
- `prompts/output-restriction/` already has `.gitkeep` — the directory exists, no `mkdir` needed.
- Story 5.4 completion note confirmed: "Confirmed `prompt-file-adapter.ts` uses `LAYER_ORDER = ["guard-rail", "validation", "workflow-instruction", "output-restriction"]` and scans each dir — file auto-discovered, no code change required."

### Regression Invariants

- `prompts/guard-rail/01-insufficient-grounding.md` — do not modify.
- `prompts/guard-rail/incident-tracking.md` — do not modify.
- `prompts/validation/incident-tracking.md` — do not modify.
- `prompts/workflow-instruction/incident-tracking.md` — do not modify.
- `src/adapters/prompts/prompt-file-adapter.ts` — do not modify.
- `src/application/prompt-service.ts` — do not modify.
- No files in `knowledge-folders/`, `app/`, or `src/` should change.

### References

- Guard-rail writing style reference: `prompts/guard-rail/01-insufficient-grounding.md`
- Existing incident guard rail: `prompts/guard-rail/incident-tracking.md`
- Existing incident validation: `prompts/validation/incident-tracking.md`
- Existing incident workflow: `prompts/workflow-instruction/incident-tracking.md`
- Prompt loading system: `src/adapters/prompts/prompt-file-adapter.ts`, `src/application/prompt-service.ts`
- Story 5.4 learnings: `_bmad-output/implementation-artifacts/5-4-add-incident-workflow-instructions.md`
- Epic 5 ACs: `_bmad-output/planning-artifacts/epics.md` → Epic 5 → Story 5.5

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — pure content story, no code execution needed.

### Completion Notes List

- Created `prompts/output-restriction/incident-tracking.md` with three bold-heading prose sections: compact answer structure, SLA state labeling, unsupported answer format.
- Confirmed `prompt-file-adapter.ts` `LAYER_ORDER` includes `"output-restriction"` as fourth element — file is auto-discovered, no code change required.
- `prompts/output-restriction/` directory already existed (`.gitkeep` present); only content file was missing.
- Did not duplicate `INSUFFICIENT_GROUNDING:` definition — referenced by name only, consistent with 5.2/5.3/5.4 pattern.
- SLA labels (met/breached/at risk/unknown) consistent with workflow and validation layers.
- Field terminology consistent: `next actions` (plural), no deviation from established terminology.
- All four ACs verified satisfied.
- No regression risk: no application code, no existing prompt files, and no knowledge-folder files were modified.

### File List

- `prompts/output-restriction/incident-tracking.md` — created
