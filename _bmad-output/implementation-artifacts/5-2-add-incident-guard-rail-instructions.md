---
baseline_commit: 789b4e69c3dff7f90d44e1c7d09a6660192740e4
---

# Story 5.2: Add Incident Guard Rail Instructions

Status: done

## Story

As a builder,
I want incident-specific guard rail instructions,
so that the assistant avoids unsafe or unsupported incident-management claims.

## Acceptance Criteria

1. **Given** the incident prompt pack is created **When** guard rail instructions are added **Then** they are stored in `prompts/guard-rail/` using a deterministic filename such as `incident-tracking.md`.

2. **Given** the assistant answers incident questions **When** the user asks about ticket status, SLA, ownership, customer impact, or next actions **Then** the guard rail instructs the assistant to rely on retrieved incident files rather than general assumptions.

3. **Given** retrieved files do not support a requested incident claim **When** the assistant prepares an answer **Then** the guard rail requires the assistant to state that it cannot confirm the claim from available incident files.

4. **Given** incident data may contain operationally sensitive details **When** the assistant answers **Then** the guard rail prohibits exposing secrets, credentials, private personal data, or unsupported escalation instructions.

## Tasks / Subtasks

- [x] Task 1 — Create incident guard rail file (AC: #1, #2, #3, #4)
  - [x] Create `prompts/guard-rail/incident-tracking.md`
  - [x] Content must address all 4 ACs: grounding requirement, unsupported-claim behavior, sensitive-data prohibition
  - [x] Do NOT duplicate the global insufficient-grounding rule already in `01-insufficient-grounding.md` — this file adds incident-domain specifics only

- [x] Task 2 — Verify alphabetical load order (AC: #1)
  - [x] Confirm `incident-tracking.md` sorts after `01-insufficient-grounding.md` alphabetically (`i` > `0`) — no rename needed
  - [x] No code changes required; `src/adapters/prompts/prompt-file-adapter.ts` already loads files alphabetically within each folder (AD-7)

### Review Findings

- [x] [Review][Patch] "state explicitly" omits `INSUFFICIENT_GROUNDING:` marker — incident rule says "state explicitly that you cannot confirm" but does not instruct the LLM to use the `INSUFFICIENT_GROUNDING:` marker that `chat-service.ts` checks; LLM may produce plain-English refusal, bypassing marker detection and triggering unnecessary repair cycle [`prompts/guard-rail/incident-tracking.md:5`]
- [x] [Review][Defer] Sensitive data rule has no output filter in validation layer [`prompts/guard-rail/incident-tracking.md:9`] — deferred, pre-existing architecture gap; adding PII/credential output scanning is out of scope for this story
- [x] [Review][Defer] No test coverage for incident guard rail + marker interaction — deferred, pre-existing; covered by Story 5.6 end-to-end verification
- [x] [Review][Defer] "Non-public escalation procedures" undefined [`prompts/guard-rail/incident-tracking.md:9`] — deferred, pre-existing; requires org-policy definition beyond prompt scope

## Dev Notes

### Nature of This Story

**This is a pure content story — no application code changes.**
- Only one new `.md` file created: `prompts/guard-rail/incident-tracking.md`
- No changes to `src/`, `app/`, `knowledge-folders/`, or any config file.
- The existing prompt loader already handles all files in `prompts/guard-rail/` alphabetically — no loader changes needed.

### File to Create

```
prompts/
  guard-rail/
    01-insufficient-grounding.md   ← existing, do NOT modify
    incident-tracking.md           ← NEW (this story)
```

Filename `incident-tracking.md` satisfies AC #1's "deterministic filename" requirement. It sorts after `01-insufficient-grounding.md` alphabetically, so global grounding rules fire before domain-specific incident rules — correct order.

### Content Guidance for `incident-tracking.md`

The file must be plain readable prose instructions directed at the LLM. Follow the same writing style as `prompts/guard-rail/01-insufficient-grounding.md`: direct imperative statements, no markdown headers required, concise.

Address these four behavioural rules (one per AC):

1. **Grounding rule (AC #2):** When the question concerns ticket status, SLA outcome, ticket ownership, customer or service impact, or next actions — answer only from retrieved incident files. Do not draw on general IT operations knowledge or assume standard SLA values not present in the source files.

2. **Unsupported-claim rule (AC #3):** If the retrieved files do not contain the specific incident detail being asked about (e.g., ticket ID not found, SLA value not present, owner not named), state explicitly that the claim cannot be confirmed from the available incident files. Do not infer or guess ticket details.

3. **Sensitive-data prohibition (AC #4):** Do not reproduce or infer credentials, API keys, passwords, internal escalation contacts, private personal data (phone numbers, personal emails), or non-public escalation procedures even if such data appears in source files.

4. **No invented IDs or deadlines (AC #3 + #4):** Never fabricate ticket IDs, SLA deadlines, owner names, or status values. If the answer requires a value that is not explicitly present in the retrieved chunks, omit it and note the gap.

### Existing Guard Rail — Do Not Duplicate

`prompts/guard-rail/01-insufficient-grounding.md` already handles the global case where source context is insufficient and triggers `INSUFFICIENT_GROUNDING:`. Do **not** repeat that trigger format. The incident-specific file supplements it by narrowing the rules to the incident domain — it applies when the model does have some retrieved incident files but must be guided on what it may and may not claim from them.

### Architecture Constraints

- **AD-7 (Deterministic prompt layer order):** Prompt folders compose in fixed order: `guard-rail` → `validation` → `workflow-instruction` → `output-restriction`. Files within each folder sort alphabetically. This story only touches `guard-rail/`.
- **NFR16:** A builder changes agent behavior by editing the prompt file — no application code change. This story is the first incident-domain application of NFR16.
- **AD-2 (Single Next.js prototype shell):** No changes to `app/` or `src/`.

### Prompt Loader Reference

The prompt loading system lives at:
- `src/adapters/prompts/prompt-file-adapter.ts` — reads all `.md` files from each prompt folder, sorted alphabetically, concatenates them as the composed prompt layer
- `src/application/prompt-service.ts` — orchestrates layer composition order (guard-rail first)

No changes to either file. The new `incident-tracking.md` will be picked up automatically on next server start or prompt-cache reload.

### Previous Story Learnings (from Story 5.1)

- Story 5.1 created 8 incident ticket files under `knowledge-folders/default/incidents/`. Those files are the corpus this guard rail will apply to.
- Story 5.1 confirmed the Ford Thailand context (ICT timezone, Ford Parts Catalog API, dealer networks) — write guard rail instructions that are corpus-agnostic (they apply to any incident corpus, not just these 8 files).
- Story 5.1 noted that SLA Outcome values are full prose sentences (not short categorical tokens). The guard rail should not assume a specific SLA format — it should reference whatever SLA information is present in retrieved chunks.
- Story 5.1 was pure content, no code. This story is the same pattern.

### Regression Invariants

Since this story only adds one file under `prompts/guard-rail/`:
- No TypeScript compilation impact
- No test regressions possible
- The existing `01-insufficient-grounding.md` guard rail continues to apply unchanged
- The prompt-cache will reload the new file on next request (prompt-file-adapter caches per load cycle)

### References

- Story 5.2 AC source: `_bmad-output/planning-artifacts/epics.md` — Epic 5, Story 5.2
- Existing guard rail: `prompts/guard-rail/01-insufficient-grounding.md`
- Prompt loader: `src/adapters/prompts/prompt-file-adapter.ts`, `src/application/prompt-service.ts`
- Architecture load order: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md` — AD-7
- Sample incident corpus: `knowledge-folders/default/incidents/` (8 files from Story 5.1)

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — pure content creation, no compilation or runtime errors.

### Completion Notes List

- Created `prompts/guard-rail/incident-tracking.md` with four behavioural rules covering all 4 ACs
- AC #1: file placed in `prompts/guard-rail/` with deterministic filename `incident-tracking.md`
- AC #2: grounding rule instructs reliance on retrieved incident files only for status, SLA, ownership, customer impact, next actions
- AC #3: unsupported-claim rule requires explicit "cannot confirm" statement + no-fabricated-identifiers rule
- AC #4: sensitive-data restriction prohibits credentials, private personal data, non-public escalation procedures
- Did not duplicate `INSUFFICIENT_GROUNDING:` trigger from `01-insufficient-grounding.md` — incident file adds domain-specific rules only
- Verified alphabetical order: `01-insufficient-grounding.md` (global) loads before `incident-tracking.md` (incident-specific) — correct layering
- No code changes; `src/adapters/prompts/prompt-file-adapter.ts` picks up new file automatically on next prompt-cache reload (AD-7, NFR16)

### File List

- `prompts/guard-rail/incident-tracking.md` — NEW
- `_bmad-output/implementation-artifacts/5-2-add-incident-guard-rail-instructions.md` — MODIFIED
- `_bmad-output/implementation-artifacts/sprint-status.yaml` — MODIFIED
