# Sprint Change Proposal - Implementation Readiness Corrections

**Date:** 2026-06-30
**Project:** ford-training
**Trigger:** Implementation readiness assessment returned `NEEDS WORK`
**Mode:** Batch
**Recommended Scope:** Moderate - backlog/story reorganization before implementation
**Approval Status:** Approved by user on 2026-06-30
**Application Status:** Applied to `_bmad-output/planning-artifacts/epics.md`

## 1. Issue Summary

The implementation readiness assessment found that the planning artifacts are close to ready, but two major story-planning defects should be corrected before Phase 4 implementation starts:

1. Story 1.1 does not explicitly bootstrap the greenfield Next.js project, even though architecture defines a specific app shell, folder seed, and technology stack.
2. Story 2.4 requires Gemini image descriptor infrastructure before Epic 3 introduces the Gemini adapter and Gemini configuration handling.

Supporting evidence:

- Readiness report status: `NEEDS WORK`.
- Major Issue 1: "Greenfield project setup is implicit, not explicit."
- Major Issue 2: "Image ingestion has a forward dependency on Gemini adapter work."

## 2. Impact Analysis

### Epic Impact

**Epic 1: First-Screen Grounded Chat Shell**

- Still valid.
- Needs Story 1.1 expanded so the first implementation story creates a runnable Next.js baseline and the architecture seed folders.
- Needs Story 1.4 clarified so typed error rendering can be implemented against fixtures/mock responses until backend producers exist.

**Epic 2: Configured Knowledge Folder Indexing**

- Still valid.
- Needs Story 2.4 changed so it does not depend on future Gemini answer-generation work.
- Recommended approach: move a minimal server-only Gemini adapter/configuration foundation into Epic 2 before image ingestion.

**Epic 3: Grounded Gemini Answer Pipeline**

- Still valid.
- Story 3.3 should reuse the shared Gemini adapter/configuration foundation introduced in Epic 2, then extend it for answer generation.

**Epic 4: Verifiable References and Answer Trust UX**

- No change required.

**Epic 5: Incident Tracking Use Case Sample Pack**

- Still valid.
- Add note that this is prototype validation/sample-pack work, not the core MVP shell.

### Story Impact

- Modify Story 1.1 acceptance criteria.
- Modify Story 1.4 acceptance criteria.
- Add new Story 2.4: "Create Server-Side Gemini Adapter Foundation".
- Renumber existing Story 2.4 to Story 2.5.
- Renumber existing Story 2.5 to Story 2.6.
- Modify Story 3.3 acceptance criteria to reuse the shared Gemini adapter.
- Add an Epic 5 positioning note.

### Artifact Conflicts

**PRD:** No change needed. Existing FRs still stand.

**Architecture:** No change needed. Architecture already supports the proposed correction through AD-3, AD-6, and the `src/adapters/gemini/` seed.

**UX:** No change needed. UX already supports typed error states and Gemini configuration errors.

**Epics:** Changes required in `epics.md`.

## 3. Recommended Approach

Recommended path: **Direct Adjustment**.

Rationale:

- The product scope and architecture remain correct.
- No completed implementation work needs rollback.
- The fix is localized to story sequencing and acceptance criteria.
- Pulling a minimal Gemini adapter foundation into Epic 2 preserves Epic 2 independence while keeping image ingestion in the mixed-format ingestion epic.

Effort estimate: Low to Medium.

Risk level: Low.

Timeline impact: Minimal if corrected before sprint planning.

Alternatives considered:

- Move image ingestion out of Epic 2 into Epic 3 or Epic 5. This is viable but weakens Epic 2's mixed-format ingestion promise.
- Split image ingestion into metadata-only recognition in Epic 2 and descriptors later. This is viable but creates a partial feature that may be less useful for testing FR-5.
- Review MVP scope. Not needed because the issue is sequencing, not product feasibility.

## 4. Detailed Change Proposals

### Change 1: Expand Story 1.1 To Include Greenfield Bootstrap

**Artifact:** `_bmad-output/planning-artifacts/epics.md`

**Story:** Story 1.1: Open First-Screen Chat Without Authentication

**Section:** Acceptance Criteria

**OLD:**

```markdown
**Given** the app is running
**When** an internal user opens the root URL
**Then** the first screen displays the usable chat interface
**And** no login, signup, profile, role-selection, marketing hero, onboarding wall, upload control, or folder picker is shown.
```

**NEW:**

```markdown
**Given** the repository is ready for implementation
**When** the initial app baseline is created
**Then** a Next.js App Router TypeScript app can run locally
**And** the baseline includes the architecture seed folders: `app/`, `src/application/`, `src/domain/`, `src/adapters/`, `src/ui/`, `prompts/`, `knowledge-folders/default/`, and `.cache/knowledge-index/`
**And** required dependencies from the architecture stack are installed or explicitly deferred with implementation notes.

**Given** the app is running
**When** an internal user opens the root URL
**Then** the first screen displays the usable chat interface
**And** no login, signup, profile, role-selection, marketing hero, onboarding wall, upload control, or folder picker is shown.
```

**Rationale:** Makes the first story independently implementable in a greenfield repo and aligns it with architecture AD-2 and the structural seed.

### Change 2: Clarify Story 1.4 Uses Fixtures For Future Backend Errors

**Artifact:** `_bmad-output/planning-artifacts/epics.md`

**Story:** Story 1.4: Show Loading, Runtime Error, And Empty States

**Section:** Acceptance Criteria

**OLD:**

```markdown
**Given** the backend returns a typed runtime error such as `missing_folder`, `gemini_config`, `prompt_load`, `validation_failed`, or `index_unavailable`
**When** the response is rendered
**Then** the UI shows a clear error panel with builder-oriented next-step text
**And** fatal errors are announced assertively for assistive technology.
```

**NEW:**

```markdown
**Given** the UI receives a typed runtime error fixture or backend response such as `missing_folder`, `gemini_config`, `prompt_load`, `validation_failed`, or `index_unavailable`
**When** the response is rendered
**Then** the UI shows a clear error panel with builder-oriented next-step text
**And** fatal errors are announced assertively for assistive technology.
**And** backend production of these typed errors may be completed by the later stories that own each backend capability.
```

**Rationale:** Keeps Epic 1 independent while preserving the typed error contract.

### Change 3: Add New Story 2.4 For Server-Side Gemini Adapter Foundation

**Artifact:** `_bmad-output/planning-artifacts/epics.md`

**Location:** Insert before current Story 2.4.

**NEW:**

```markdown
### Story 2.4: Create Server-Side Gemini Adapter Foundation

As a builder,
I want a minimal server-side Gemini adapter and configuration foundation,
So that image ingestion can generate descriptors without exposing credentials or depending on future answer-generation stories.

**Acceptance Criteria:**

**Given** Gemini configuration is required by an ingestion or answer-generation adapter
**When** server-side configuration is resolved
**Then** the adapter reads model and credential settings from environment or server-only configuration
**And** no Gemini credential value is exposed to browser code, API responses, or logs.

**Given** Gemini configuration is missing or invalid
**When** a Gemini-dependent operation is requested
**Then** the adapter returns a typed `gemini_config` error
**And** the caller can skip or fail the operation according to the owning story's behavior.

**Given** a Gemini API call is needed by an adapter
**When** the adapter invokes Gemini
**Then** it uses the configured `gemini-2.5-flash` model by default
**And** provider responses are normalized before being returned to application services.
```

**Rationale:** Removes the forward dependency from image ingestion while preserving server-only credential handling from architecture AD-3.

### Change 4: Renumber Existing Story 2.4 To Story 2.5

**Artifact:** `_bmad-output/planning-artifacts/epics.md`

**Story:** Current Story 2.4: Ingest Image Sources With Gemini Descriptors

**OLD:**

```markdown
### Story 2.4: Ingest Image Sources With Gemini Descriptors
```

**NEW:**

```markdown
### Story 2.5: Ingest Image Sources With Gemini Descriptors
```

**Additional acceptance criterion to add:**

```markdown
**Given** the server-side Gemini adapter foundation exists
**When** image indexing runs
**Then** image descriptor generation uses that shared adapter and configuration handling.
```

**Rationale:** Makes image ingestion depend on a prior story in the same epic instead of future Epic 3 work.

### Change 5: Renumber Existing Story 2.5 To Story 2.6

**Artifact:** `_bmad-output/planning-artifacts/epics.md`

**Story:** Current Story 2.5: Build Index Status And Privacy-Limited Operational Logs

**OLD:**

```markdown
### Story 2.5: Build Index Status And Privacy-Limited Operational Logs
```

**NEW:**

```markdown
### Story 2.6: Build Index Status And Privacy-Limited Operational Logs
```

**Rationale:** Maintains clean sequential story numbering after inserting the new Gemini foundation story.

### Change 6: Update Story 3.3 To Reuse Shared Gemini Adapter

**Artifact:** `_bmad-output/planning-artifacts/epics.md`

**Story:** Story 3.3: Generate Grounded Answers With Gemini Server-Side

**Section:** Acceptance Criteria

**OLD:**

```markdown
**Given** relevant chunks and prompt layers are available
**When** answer generation runs
**Then** the server-side Gemini adapter calls `gemini-2.5-flash`
**And** the browser never receives Gemini credentials or raw provider responses.
```

**NEW:**

```markdown
**Given** relevant chunks, prompt layers, and the shared server-side Gemini adapter foundation are available
**When** answer generation runs
**Then** the answer-generation adapter calls `gemini-2.5-flash` through the shared Gemini foundation
**And** the browser never receives Gemini credentials or raw provider responses.
```

**Rationale:** Prevents duplicate Gemini adapter concepts and clarifies that Epic 3 extends the adapter foundation introduced in Epic 2.

### Change 7: Add Epic 5 Validation-Pack Positioning Note

**Artifact:** `_bmad-output/planning-artifacts/epics.md`

**Location:** Under Epic 5 description.

**NEW:**

```markdown
**Planning note:** Epic 5 is prototype validation and sample-pack work. It helps prove the grounded-answer pipeline and success metrics after the core MVP capabilities are in place; it is not required to bootstrap the core chat/index/retrieval shell.
```

**Rationale:** Keeps sprint planning clear about core MVP work versus evaluation corpus/prompt-pack work.

## 5. Checklist Results

### Section 1: Understand the Trigger and Context

- [x] 1.1 Triggering story identified: Story 1.1 and Story 2.4 from readiness review.
- [x] 1.2 Core problem defined: planning/story sequencing defects, not product-scope change.
- [x] 1.3 Evidence collected: implementation readiness report.

### Section 2: Epic Impact Assessment

- [x] 2.1 Current impacted epics can still be completed after story edits.
- [x] 2.2 Existing epic scope can be modified; no new epic required.
- [x] 2.3 Remaining planned epics reviewed.
- [x] 2.4 No future epics invalidated.
- [x] 2.5 Story sequence should change inside Epic 2.

### Section 3: Artifact Conflict and Impact Analysis

- [x] 3.1 PRD has no conflict and needs no change.
- [x] 3.2 Architecture has no conflict and needs no change.
- [x] 3.3 UX has no conflict and needs no change.
- [N/A] 3.4 No additional implementation artifacts exist yet.

### Section 4: Path Forward Evaluation

- [x] 4.1 Direct Adjustment: viable, low-to-medium effort, low risk.
- [N/A] 4.2 Potential Rollback: not applicable; no implementation work has been completed.
- [N/A] 4.3 PRD MVP Review: not needed; MVP remains achievable.
- [x] 4.4 Selected approach: Direct Adjustment.

### Section 5: Sprint Change Proposal Components

- [x] 5.1 Issue summary created.
- [x] 5.2 Epic impact and artifact adjustment needs documented.
- [x] 5.3 Recommended path forward documented.
- [x] 5.4 PRD MVP impact and action plan defined.
- [x] 5.5 Handoff plan defined.

### Section 6: Final Review and Handoff

- [x] 6.1 Checklist completion reviewed.
- [x] 6.2 Proposal is specific and actionable.
- [!] 6.3 User approval pending.
- [N/A] 6.4 No sprint-status.yaml exists yet; sprint planning has not run.
- [!] 6.5 Handoff pending approval.

## 6. Implementation Handoff

**Scope classification:** Moderate.

**Recommended handoff:** Product Owner / Developer agents for backlog correction, then rerun Implementation Readiness.

**Responsibilities:**

- Product/backlog owner: approve story sequence and wording changes.
- Developer agent: apply approved edits to `epics.md`.
- Readiness workflow: rerun `bmad-check-implementation-readiness` after edits.
- Sprint planning workflow: run `bmad-sprint-planning` only after readiness passes.

**Success criteria:**

- Story 1.1 includes explicit project bootstrap criteria.
- Story 1.4 can be completed without future backend producers.
- Gemini adapter foundation appears before image descriptor ingestion.
- Story 3.3 reuses the shared Gemini foundation.
- Epic 5 is clearly marked as validation/sample-pack work.
- Readiness status changes from `NEEDS WORK` to `READY` or has no major story-planning issues remaining.

## 7. Approval Request

Approved by user and applied to `epics.md`.

## 8. Workflow Completion

- Issue addressed: Implementation readiness found Story 1.1 bootstrap ambiguity and Story 2.4 Gemini forward dependency.
- Change scope: Moderate backlog/story reorganization.
- Artifacts modified: `_bmad-output/planning-artifacts/epics.md`; this proposal document.
- Routed to: Readiness workflow for re-check, then sprint planning if readiness passes.
