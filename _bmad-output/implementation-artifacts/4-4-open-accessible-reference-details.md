---
baseline_commit: 7f2cc31bcf6562eacbc40e92b58687ebe9b1f3ea
---

# Story 4.4: Open Accessible Reference Details

## Story

**As an** internal user,
**I want** to select a Reference card and inspect its details,
**so that** I can copy or manually open the source path with confidence.

## Status

done

## Acceptance Criteria

**Given** a Reference card is visible
**When** the user clicks it or selects it by keyboard
**Then** reference details open inline or in a single accessible overlay
**And** the details include full path, file type, and any available locator metadata.

**Given** reference details are open
**When** the user presses `Esc`
**Then** the details close
**And** focus returns to the originating Reference card or a logical nearby control.

**Given** a keyboard-only user navigates the references
**When** they tab through Reference cards and details
**Then** focus order follows message order and references remain operable without a mouse.

## Tasks / Subtasks

- [x] **Task 1**: Make each rendered reference card operable without changing the chat API contract (AC: 1, 3)
  - [x] Keep the existing inline "References" section attached to the assistant article.
  - [x] Convert the reference card surface in `src/ui/chat-shell.tsx` into a keyboard-operable control or equivalent accessible pattern.
  - [x] Preserve existing full path, file type, optional locator labels, long-path wrapping, deduplication, and fail-closed behavior.
  - [x] Do not infer or create references from answer text, diagnostics, recent messages, or session history.

- [x] **Task 2**: Open one accessible reference-details view for the selected card (AC: 1)
  - [x] Implement inline details or a single overlay within `src/ui/chat-shell.tsx`; choose the smallest accessible pattern that fits the current compact UI.
  - [x] Show full path, file type, and only available optional locator metadata (`workbookSheet`, `page`, `section`).
  - [x] Ensure at most one details view is open at a time.
  - [x] Keep detail content copyable as visible text, not tooltip-only content.

- [x] **Task 3**: Close details predictably and restore focus (AC: 2, 3)
  - [x] Close details on `Esc`.
  - [x] Return focus to the originating reference card when it still exists, or to a logical nearby control if it does not.
  - [x] Preserve message-order keyboard navigation through user messages, assistant messages, references, details, and composer.
  - [x] Ensure the interaction works for mouse and keyboard users.

- [x] **Task 4**: Add focused regression coverage for reference details (AC: 1, 2, 3)
  - [x] Test click opens details with full path, file type, and locator metadata.
  - [x] Test keyboard activation opens details.
  - [x] Test `Esc` closes details and focus returns to the originating reference card.
  - [x] Test only one details view is open at a time.
  - [x] Keep existing Story 4.1, 4.2, and 4.3 reference tests passing.

- [x] **Task 5**: Run validation and update story records (AC: 1, 2, 3)
  - [x] Run focused chat-shell tests.
  - [x] Run the full Vitest suite.
  - [x] Run TypeScript and lint checks.
  - [x] Update the Dev Agent Record, File List, Change Log, and sprint status after implementation.

### Review Findings

- [x] [Review][Patch] Native button wrapped structured reference card content and could produce invalid/inconsistent accessible markup [`src/ui/chat-shell.tsx`] - replaced the native button wrapper with a valid `role="button"` structured card control.
- [x] [Review][Patch] Duplicate reference basenames could produce ambiguous accessible names [`src/ui/chat-shell.tsx`, `src/ui/chat-shell.test.tsx`] - expanded reference control labels with full path, file type, and locator metadata, with regression coverage.
- [x] [Review][Patch] Focus-visible styling was indistinct from hover/expanded states [`src/ui/chat-shell.css`] - added a dedicated focus outline and stronger focused border treatment.

## Dev Notes

### Architecture Constraints

- This is UI adapter work. Keep implementation in `src/ui/chat-shell.tsx`, `src/ui/chat-shell.css`, and `src/ui/chat-shell.test.tsx`.
- Do not change backend retrieval, validation, Gemini, prompt loading, indexing, or the `/api/agent/chat` response contract.
- Reuse `Reference` from `src/domain/types.ts`. Required fields are `fullPath` and `fileType`; optional fields are `workbookSheet`, `page`, and `section`.
- Architecture AD-9 defines references as structured response objects. UI details must display only validated `Reference` data already attached to the assistant message.
- Preserve AD-10 session-only conversation behavior. `recentMessages` sent to the server must remain only `{ role, content }`; selected details state should not be sent to the server.
- Preserve the Story 4.1 fail-closed rule: a grounded `ok: true` answer with missing, empty, malformed, or whitespace-only answer/reference data renders validation failure guidance, not a source-backed answer.
- No new npm dependencies are required.

### Current Code State

- `src/ui/chat-shell.tsx` validates references with `isReference`, deduplicates them with `dedupeReferences`, stores them on visible/session assistant messages, and renders `.reference-card` elements inside each assistant article.
- Reference cards currently show `Full path`, `File type`, and optional `Sheet`, `Page`, and `Section` values, but they are plain `div` elements and are not selectable.
- `.reference-path-value` already uses monospace text, long-path wrapping, and `user-select: text`; preserve that copyable behavior.
- Existing tests in `src/ui/chat-shell.test.tsx` cover inline references, optional locator metadata, malformed reference fail-closed behavior, deduplication, session persistence, keyboard message order, and CSS guardrails.

### Implementation Guidance

- Prefer local UI state in `ChatShell` for the active reference details key. Use the existing stable reference key ingredients (`message.id`, reference index, `fullPath`, `fileType`, `workbookSheet`, `page`, `section`) to identify the selected card.
- A compact inline details panel directly after the selected card is acceptable and likely simpler than a modal overlay. If using an overlay, it must be the only overlay and must handle focus management correctly.
- If using buttons for cards, avoid nesting copyable path text in a way that prevents text selection. A card-level button plus separate visible detail panel is acceptable if the full path remains visible and copyable in the detail panel.
- Include a visible close control for details in addition to `Esc` so mouse and touch users have a clear path out.
- Keep details visually compact and verification-oriented. Do not add a marketing-style preview, file opening integration, upload/folder picker affordance, or source-content preview.
- Do not change dedupe behavior from Story 4.3: preserve first occurrence order, remove exact duplicates, and keep same-path references with different locator metadata distinct.

### Previous Story Intelligence

- Story 4.3 added UI-layer reference deduplication and review fixes for empty paths and empty locator strings. Do not loosen those validation checks.
- Story 4.2 established full file-level card labels and long-path wrapping. Details should reuse the same field vocabulary so users do not see competing labels.
- Story 4.1 established references attached to answers, session preservation of assistant references, and fail-closed handling for malformed grounded answers.

### Files to Modify

| File | Change |
| --- | --- |
| `src/ui/chat-shell.tsx` | Add reference card interaction, details rendering, Escape close, and focus return |
| `src/ui/chat-shell.css` | Add compact interactive/detail styles while preserving wrapping and target-size guardrails |
| `src/ui/chat-shell.test.tsx` | Add regression tests for click, keyboard activation, Escape close/focus return, and single-open behavior |
| `_bmad-output/implementation-artifacts/sprint-status.yaml` | Workflow status updates |
| `_bmad-output/implementation-artifacts/4-4-open-accessible-reference-details.md` | Dev record, task status, file list, change log |

### Do Not Touch

- `src/application/chat-service.ts`
- `src/application/retrieval-service.ts`
- `src/application/chat-envelope.ts`
- `src/domain/types.ts` unless a real type bug is discovered
- `app/api/agent/chat/route.ts`
- Gemini, prompt, parser, filesystem, and index adapters
- Unsupported/failed answer visual distinction for Story 4.5
- Reference diagnostics for Story 4.6

### Testing Notes

- Focused test command: `npm test -- src/ui/chat-shell.test.tsx`.
- Full validation commands: `npm test`, `npx tsc --noEmit`, and `npm run lint`.
- Use React Testing Library to assert accessible roles/names, keyboard activation, `Esc` behavior, focus return, and detail content.

### References

- [Epics: Story 4.4](../planning-artifacts/epics.md) - acceptance criteria for accessible reference details
- [Architecture Spine AD-9](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - structured `references[]` objects
- [Architecture Spine AD-10](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - session-only conversation
- [UX Experience: Answer reference details](../planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md) - click / keyboard select, Esc close, focus order
- [UX Design: Reference Card](../planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md) - full paths, optional locators, compact work-tool styling
- [Previous Story 4.3](4-3-support-multiple-deduplicated-references.md) - dedupe, validation, and deferred details behavior

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- Baseline commit: `7f2cc31bcf6562eacbc40e92b58687ebe9b1f3ea`.
- Story started: sprint status moved to `in-progress`.
- RED focused tests: `npm test -- src/ui/chat-shell.test.tsx` - failed on missing selectable reference details behavior.
- Focused tests: `npm test -- src/ui/chat-shell.test.tsx` - 36 passed.
- Full regression: `npm test` - 187 passed, 1 skipped.
- TypeScript: `npx tsc --noEmit` - passed.
- Lint: `npm run lint` - passed.
- Code review: Blind Hunter, Edge Case Hunter, and Acceptance Auditor reported three patch findings.
- Post-review focused tests: `npm test -- src/ui/chat-shell.test.tsx` - 37 passed.
- Post-review TypeScript: `npx tsc --noEmit` - passed.
- Post-review lint: `npm run lint` - passed.
- Post-review full regression: `npm test` - 188 passed, 1 skipped.

### Completion Notes List

- Added keyboard- and mouse-operable reference cards that open inline details for validated assistant references.
- Added a single active details panel that shows full path, file type, and available locator metadata while keeping details visible and copyable.
- Added `Esc` close handling with focus restored to the originating reference card, plus a visible close control.
- Preserved existing reference validation, deduplication, fail-closed grounded-answer behavior, and session-only request shape.
- Code review findings fixed: reference cards now use valid structured button semantics, accessible labels distinguish duplicate filenames, and keyboard focus has a dedicated visible treatment.

### Change Log

- 2026-07-01: Created Story 4.4 context for accessible reference details.
- 2026-07-01: Implemented accessible inline reference details and regression tests.
- 2026-07-01: Addressed code review findings and marked story done.

### File List

- `src/ui/chat-shell.tsx` (MODIFIED)
- `src/ui/chat-shell.css` (MODIFIED)
- `src/ui/chat-shell.test.tsx` (MODIFIED)
- `_bmad-output/implementation-artifacts/4-4-open-accessible-reference-details.md` (NEW/MODIFIED)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (MODIFIED)
