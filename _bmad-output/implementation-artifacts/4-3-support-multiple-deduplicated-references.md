---
baseline_commit: d0310633e4503338193de5a9bc0005cb0805412b
---

# Story 4.3: Support Multiple Deduplicated References

## Story

**As an** internal user,
**I want** answers that use multiple sources to show each relevant source once,
**so that** I can understand the evidence without seeing noisy duplicates.

## Status

done

## Acceptance Criteria

**Given** an answer uses multiple Knowledge Sources
**When** the UI renders References
**Then** multiple Reference cards are shown.

**Given** the backend returns duplicate References with the same `fullPath` and locator
**When** References are prepared for display
**Then** duplicates are removed or not rendered twice.

**Given** two References share the same `fullPath` but different locator metadata
**When** References are rendered
**Then** both may appear if they point to distinct pages, sections, or workbook sheets.

**Given** a source was not part of retrieved context
**When** the answer is displayed
**Then** the UI does not imply that source was used.

## Tasks / Subtasks

- [x] **Task 1**: Deduplicate validated assistant references before display and session storage (AC: 1, 2, 3, 4)
  - [x] Add a small UI-layer helper in `src/ui/chat-shell.tsx` that deduplicates only valid `Reference` objects by `fullPath`, `fileType`, `workbookSheet`, `page`, and `section`.
  - [x] Preserve multiple cards when the same `fullPath` has different locator metadata.
  - [x] Use only the backend-provided `references` array; do not infer or invent sources from answer text, diagnostics, recent messages, or session history.
  - [x] Keep the fail-closed behavior for malformed, empty, or missing references on grounded answers.

- [x] **Task 2**: Render the deduplicated list without changing reference-card semantics (AC: 1, 2, 3)
  - [x] Keep the existing inline "References" section inside the same assistant article.
  - [x] Render every distinct reference as a full card using the Story 4.2 labels and wrapping behavior.
  - [x] Preserve stable React keys and avoid duplicate key collisions after dedupe.
  - [x] Do not add selectable reference details; Story 4.4 owns that interaction.

- [x] **Task 3**: Add regression coverage for multiple and deduplicated references (AC: 1, 2, 3, 4)
  - [x] Test multiple distinct references render as multiple cards.
  - [x] Test exact duplicate references render once.
  - [x] Test same-path references with different `page`, `section`, or `workbookSheet` metadata remain distinct.
  - [x] Test unrelated sources are not displayed when they are not present in the response `references`.
  - [x] Keep existing Story 4.1 and 4.2 tests passing.

- [x] **Task 4**: Run validation and update story records (AC: 1, 2, 3, 4)
  - [x] Run focused chat-shell tests.
  - [x] Run the full Vitest suite.
  - [x] Run TypeScript and lint checks.
  - [x] Update the Dev Agent Record, File List, Change Log, and sprint status after implementation.

### Review Findings

- [x] [Review][Patch] Empty reference paths could render blank source cards [`src/ui/chat-shell.tsx`] - require non-empty trimmed `fullPath` before accepting a reference.
- [x] [Review][Patch] Empty locator strings could create duplicate-looking hidden-distinct cards [`src/ui/chat-shell.tsx`] - require non-empty trimmed `workbookSheet` and `section` values when present.

## Dev Notes

### Architecture Constraints

- This is UI adapter work. Keep implementation in `src/ui/chat-shell.tsx` and `src/ui/chat-shell.test.tsx`; `src/ui/chat-shell.css` should not need changes unless tests reveal a display regression.
- Do not change backend retrieval, validation, Gemini, prompt loading, indexing, or the `/api/agent/chat` response contract for this story.
- Reuse `Reference` from `src/domain/types.ts`. Required fields are `fullPath` and `fileType`; optional fields are `workbookSheet`, `page`, and `section`.
- Architecture AD-9 says references are structured response objects and are deduplicated by `fullPath` plus locator. The UI should defensively apply the same rule to prevent noisy duplicate cards if the backend adapter regresses.
- Preserve the Story 4.1 fail-closed rule: a grounded `ok: true` answer with missing, empty, malformed, or whitespace-only answer/reference data must render validation failure guidance, not a source-backed answer.
- Preserve session-only history and the request contract. Browser-visible messages may carry UI reference metadata; `recentMessages` sent to the server must remain only `{ role, content }`.
- No new npm dependencies are required.

### Current Code State

- `src/ui/chat-shell.tsx` validates response references with `isReference`, stores `references?: Reference[]` on visible/session assistant messages, and renders cards from `message.references`.
- The current UI accepts any valid reference list as-is; duplicate references with the same path and locator will render as repeated cards.
- Reference cards are rendered inline below the answer in `.reference-section` and already show `Full path`, `File type`, and optional `Sheet`, `Page`, and `Section` fields.
- Existing tests in `src/ui/chat-shell.test.tsx` cover inline references, optional locator metadata, malformed reference fail-closed behavior, preserved references across later submits, session persistence, keyboard message order, and reference-card CSS guardrails.

### Implementation Guidance

- Add a pure helper near `isReference`, for example `dedupeReferences(references: Reference[]): Reference[]`, so behavior is easy to test through UI fixtures without exporting internals.
- Use an exact dedupe key that includes `fullPath`, `fileType`, and normalized optional locator values. Keep `undefined` distinct from present values and avoid truthiness rules that would drop `page: 0` if it ever appears.
- Preserve backend order for first occurrences. This keeps evidence order aligned with retrieved context and avoids surprising users.
- Do not dedupe by `fullPath` alone. Same source file with different page, section, or workbook sheet metadata can represent distinct evidence and may render as separate cards.
- Do not parse answer prose for filenames or add references from diagnostics. AC4 is satisfied by rendering only response references that pass validation and dedupe.
- Keep the UI compact and verification-oriented: references remain attached to the answer and are not hidden in a collapsed footnote, tooltip, copied-only affordance, or side panel.

### Previous Story Intelligence

- Story 4.2 refined full file-level cards and explicitly deferred deduplication to Story 4.3.
- Story 4.2 established the `Full path` / `File type` / optional locator label structure and long-path wrapping CSS contracts; preserve them.
- Story 4.1 fixed review findings around preserving assistant references across later submits, failing closed for malformed references, sanitizing persisted history, handling whitespace-only answers, and stable duplicate reference keys.
- Backend Story 3.6 created `referencesFromChunks(chunks: SourceChunk[]): Reference[]` and deduplicates references by `fullPath` plus locator before the UI receives them, but the UI should still be defensive.

### Files to Modify

| File | Change |
| --- | --- |
| `src/ui/chat-shell.tsx` | Deduplicate validated response references before storing/rendering assistant messages |
| `src/ui/chat-shell.test.tsx` | Add regression tests for multiple distinct references, exact duplicates, distinct locators, and no invented sources |
| `_bmad-output/implementation-artifacts/sprint-status.yaml` | Workflow status updates |
| `_bmad-output/implementation-artifacts/4-3-support-multiple-deduplicated-references.md` | Dev record, task status, file list, change log |

### Do Not Touch

- `src/application/chat-service.ts`
- `src/application/retrieval-service.ts`
- `src/application/chat-envelope.ts`
- `src/domain/types.ts` unless a real type bug is discovered
- `app/api/agent/chat/route.ts`
- Gemini, prompt, parser, filesystem, and index adapters
- Reference details click/keyboard behavior for Story 4.4

### Testing Notes

- Focused test command: `npm test -- src/ui/chat-shell.test.tsx`.
- Full validation commands: `npm test`, `npx tsc --noEmit`, and `npm run lint`.
- Use React Testing Library assertions on rendered cards. Continue using CSS-file assertions only for layout contracts already covered by Story 4.2.

### References

- [Epics: Story 4.3](../planning-artifacts/epics.md) - acceptance criteria for multiple deduplicated references
- [Architecture Spine AD-9](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - structured `references[]` objects and dedupe by path plus locator
- [Architecture Spine AD-10](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - session-only conversation
- [UX Experience: Grounded answer](../planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md) - multiple reference cards for multiple files
- [UX Design: Reference Card](../planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md) - references attached to answers with full paths and optional locators
- [Previous Story 4.2](4-2-display-full-file-level-reference-cards.md) - full file-level card markup, wrapping, and deferred dedupe note

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- Baseline commit: `d0310633e4503338193de5a9bc0005cb0805412b`.
- RED focused tests: `npm test -- src/ui/chat-shell.test.tsx` - failed on duplicate reference rendering twice.
- Focused tests: `npm test -- src/ui/chat-shell.test.tsx` - 30 passed.
- Full regression: `npm test` - 181 passed, 1 skipped.
- TypeScript: `npx tsc --noEmit` - passed.
- Lint: `npm run lint` - passed.
- Code review: Blind Hunter and Acceptance Auditor reported no findings; Edge Case Hunter reported two patch findings.
- Post-review focused tests: `npm test -- src/ui/chat-shell.test.tsx` - 32 passed.
- Post-review full regression: `npm test` - 183 passed, 1 skipped.
- Post-review TypeScript: `npx tsc --noEmit` - passed.
- Post-review lint: `npm run lint` - passed.

### Completion Notes List

- Added UI-layer reference deduplication that preserves first occurrence order and treats `fullPath`, `fileType`, `workbookSheet`, `page`, and `section` as the distinctness key.
- Applied dedupe to newly received valid response references and sanitized persisted session references, while preserving fail-closed handling for malformed or empty grounded references.
- Kept same-path references with different locator metadata visible as distinct evidence cards.
- Added regression coverage for multiple references, exact duplicate removal, distinct locator preservation, and no invented reference sources.
- Code review findings fixed: empty reference paths and empty locator strings now fail closed instead of rendering blank or duplicate-looking cards.

### Change Log

- 2026-07-01: Created Story 4.3 context for multiple deduplicated references.
- 2026-07-01: Implemented defensive UI reference deduplication and regression tests.
- 2026-07-01: Addressed code review findings and marked story done.

### File List

- `src/ui/chat-shell.tsx` (MODIFIED)
- `src/ui/chat-shell.test.tsx` (MODIFIED)
- `_bmad-output/implementation-artifacts/4-3-support-multiple-deduplicated-references.md` (NEW/MODIFIED)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (MODIFIED)
