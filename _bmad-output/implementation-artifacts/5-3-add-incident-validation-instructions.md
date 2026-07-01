---
baseline_commit: 0c2f2f0964ee879303d2fb2843cb1a0658bf175d
---

# Story 5.3: Add Incident Validation Instructions

Status: done

## Story

As a builder,
I want validation instructions for incident answers,
so that status and SLA responses are checked before users see them.

## Acceptance Criteria

1. **Given** the incident prompt pack is created **When** validation instructions are added **Then** they are stored in `prompts/validation/` using deterministic filename `incident-tracking.md`.

2. **Given** the assistant returns an incident answer **When** validation runs **Then** it checks that every stated ticket status, SLA outcome, owner, or next action is grounded in retrieved incident files.

3. **Given** an answer mentions SLA compliance **When** validation runs **Then** it checks whether the answer distinguishes SLA met, SLA breached, and SLA at risk based on source data.

4. **Given** an answer is unsupported **When** validation runs **Then** it checks that the unsupported response avoids guessing ticket details and does not invent incident IDs, owners, or deadlines.

## Tasks / Subtasks

- [x] Create `prompts/validation/incident-tracking.md` (AC: #1, #2, #3, #4)
  - [x] Rule covering AC #2: grounding check — all ticket status/SLA/owner/next-action claims must trace to retrieved files
  - [x] Rule covering AC #3: SLA distinction check — answer must not flatten SLA outcomes; must reflect met/breached/at-risk as stated in source
  - [x] Rule covering AC #4: unsupported-answer check — no invented IDs, owners, or deadlines when answer cannot be grounded
- [x] Update story status and sprint-status.yaml

### Review Findings

- [x] [Review][Patch] Sensitive data restriction absent from validation layer — guard-rail has rule banning credentials/PII reproduction; validation has no equivalent post-generation check [prompts/validation/incident-tracking.md]
- [x] [Review][Patch] "No inferred values" check misses hallucinated (non-derived) fabrications — check only targets calculated values; a plausible-sounding invented owner name passes because it is not computed from component facts; AC4 requires checking unsupported response avoids inventing IDs/owners/deadlines [prompts/validation/incident-tracking.md:9]
- [x] [Review][Patch] Unsupported-answer check re-specifies INSUFFICIENT_GROUNDING format contract — re-defines trigger condition and format already owned by guard-rail, violating "Must NOT duplicate INSUFFICIENT_GROUNDING trigger" constraint [prompts/validation/incident-tracking.md:7]
- [x] [Review][Patch] SLA "or paraphrase" conflicts with grounding check — grounding check forbids carrying forward untraced content; SLA check says "reproduce or paraphrase accurately" — paraphrase allows interpretation drift with no boundary defined [prompts/validation/incident-tracking.md:5]
- [x] [Review][Patch] INSUFFICIENT_GROUNDING format: "contains only" weaker than canonical "exactly" — 01-insufficient-grounding.md says "respond with exactly"; validation says "contains only", dropping strict match + trailing space enforcement [prompts/validation/incident-tracking.md:7]
- [x] [Review][Patch] Field terminology diverges from guard-rail — guard-rail uses "next actions" (plural), "customer or service impact"; validation uses "next action" (singular), "affected customer or service" — creates ambiguity about multi-step sequences [prompts/validation/incident-tracking.md:3]
- [x] [Review][Defer] Binary grounded/ungrounded breaks on multi-ticket queries [prompts/validation/incident-tracking.md:7] — deferred, system-level design decision; current system behavior is already binary; partial-grounding support is out of scope for this story — track for story 5.6
- [x] [Review][Defer] No sequencing contract between guard-rail and validation layers — deferred, story 5.4 (workflow instructions) is the appropriate scope for establishing inter-layer ordering rules

## Dev Notes

### Nature of This Story

**Pure content story — no application code changes.**
- Create exactly one new file: `prompts/validation/incident-tracking.md`
- No changes to `src/`, `app/`, `knowledge-folders/`, or any config file.
- `src/adapters/prompts/prompt-file-adapter.ts` auto-picks up all `.md` files in `prompts/validation/` alphabetically — no loader changes needed.

### File to Create

```
prompts/validation/incident-tracking.md   ← NEW (this story's only deliverable)
```

`prompts/validation/` folder exists and is currently empty. This is the first file in this layer.

### Content Guidance for `incident-tracking.md`

Write plain readable prose directed at the LLM — imperative statements, no markdown headers required. Follow the same writing style as `prompts/guard-rail/01-insufficient-grounding.md` and `prompts/guard-rail/incident-tracking.md`: direct, concise, no unnecessary structure.

**Validation layer purpose:** The validation layer runs after the answer is composed but before it is returned. Its job is to *check the answer* — not to restrict input (guard-rail does that). Write rules that describe what the answer must satisfy.

Address these four behavioural rules (one per AC):

1. **Grounding check (AC #2):** Every specific claim in an incident answer — ticket status, SLA outcome, SLA deadline, ticket owner, affected customer, next action — must be traceable to a statement in the retrieved incident files. If a claim is present in the answer but not in the source chunks, the answer fails this validation.

2. **SLA distinction check (AC #3):** When an answer discusses SLA compliance, it must reflect the actual SLA outcome language from the source (e.g., the source says "SLA Breached" or "SLA Met" or "SLA at Risk" — the answer must not collapse these into a single generic statement, invent a categorical label not in the source, or omit the distinction when source data provides it).

3. **Unsupported-answer integrity check (AC #4):** When the answer cannot be grounded (i.e., it would trigger or has triggered an `INSUFFICIENT_GROUNDING` response), the answer must not fabricate any ticket ID, owner name, SLA deadline, status value, or next action. An unsupported answer must contain only the `INSUFFICIENT_GROUNDING:` prefix response — it must not mix a partial answer with a disclaimer.

4. **No inferred incident values:** Do not derive or extrapolate incident field values from indirect evidence. If the source says a ticket was "opened on 2025-12-01" and the SLA is "72 hours", the answer must not calculate or state a deadline not explicitly in the source.

> **Tip:** SLA Outcome values in the knowledge corpus are full prose sentences (e.g., "SLA Met — resolved within 24-hour P1 target"), not short tokens. Do not validate against assumed categorical formats.

### Existing Guard Rail — Do Not Duplicate

`prompts/guard-rail/01-insufficient-grounding.md` already defines the `INSUFFICIENT_GROUNDING:` trigger and format. `prompts/guard-rail/incident-tracking.md` already adds domain-specific input restrictions. The new validation file must **not** repeat those rules — it extends them with *answer-checking* behaviour only.

### Architecture Constraints

- **AD-7 (Deterministic prompt layer order):** Composition order: `guard-rail` → `validation` → `workflow-instruction` → `output-restriction`. This file lives in `validation/` — it runs after guard-rails have already been applied.
- **NFR16:** Builder changes agent behavior by editing the prompt file — no application code change. This story is the incident-domain application of NFR16 to the validation layer.
- **AD-2 (Single Next.js prototype shell):** No changes to `app/` or `src/`.

### Prompt Loader Reference

- `src/adapters/prompts/prompt-file-adapter.ts` — reads all `.md` files from each prompt folder, sorted alphabetically, concatenates as composed prompt layer.
- `src/application/prompt-service.ts` — orchestrates layer composition order.
- No changes needed. `incident-tracking.md` is the first (and only) file in `prompts/validation/` — alphabetical order is trivially satisfied.

### Previous Story Learnings (from Story 5.2)

- Story 5.2 is also a pure content story — same pattern applies here.
- Story 5.2 notes: SLA Outcome values are full prose sentences in the corpus, not categorical tokens. Validation rules must not assume a specific SLA format.
- Story 5.2 confirmed: write corpus-agnostic instructions (they apply to any incident corpus, not just the 8 Ford Thailand sample files).
- Story 5.2 noted: do not duplicate `INSUFFICIENT_GROUNDING:` definition — reference it, extend it.
- Story 5.1 created incident files in `knowledge-folders/default/incidents/` — that corpus is the grounding source these validation rules protect.

### Regression Invariants

- `prompts/guard-rail/01-insufficient-grounding.md` — do not modify.
- `prompts/guard-rail/incident-tracking.md` — do not modify.
- `src/adapters/prompts/prompt-file-adapter.ts` — do not modify.
- `src/application/prompt-service.ts` — do not modify.
- No files in `knowledge-folders/`, `app/`, or `src/` should change.

### References

- Guard rail writing style: `prompts/guard-rail/01-insufficient-grounding.md`
- Existing incident guard rail: `prompts/guard-rail/incident-tracking.md`
- Prompt loading system: `src/adapters/prompts/prompt-file-adapter.ts`, `src/application/prompt-service.ts`
- Story 5.2 learnings: `_bmad-output/implementation-artifacts/5-2-add-incident-guard-rail-instructions.md`
- Epic 5 ACs: `_bmad-output/planning-artifacts/epics.md` → Epic 5 → Story 5.3

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — pure content story, no application code executed.

### Completion Notes List

- Created `prompts/validation/incident-tracking.md` with four validation rules covering all 4 ACs
- AC #1: file placed in `prompts/validation/` with deterministic filename `incident-tracking.md`
- AC #2: grounding check verifies every ticket status/SLA outcome/owner/next-action claim traces to retrieved incident files
- AC #3: SLA distinction check ensures answer reflects met/breached/at-risk accurately from source; prohibits flattening or label substitution
- AC #4: unsupported-answer integrity check enforces clean `INSUFFICIENT_GROUNDING:` response with no mixed partial answers; also covers no inferred/calculated incident values
- Added separate "No inferred incident values" rule to guard against derived calculations (e.g., computing SLA deadline from open-date + duration)
- Did not duplicate `INSUFFICIENT_GROUNDING:` definition from `01-insufficient-grounding.md` — validation file references the prefix but does not redefine it
- `prompts/validation/` was empty before this story; `incident-tracking.md` is now the first (and only) file in this layer
- No changes to `src/`, `app/`, `knowledge-folders/`, or any config; prompt loader picks up file automatically

### File List

- `prompts/validation/incident-tracking.md` — NEW
- `_bmad-output/implementation-artifacts/5-3-add-incident-validation-instructions.md` — MODIFIED
- `_bmad-output/implementation-artifacts/sprint-status.yaml` — MODIFIED
