---
baseline_commit: 0543184
---

# Story 4.2: Display Full File-Level Reference Cards

## Story

**As an** internal user,
**I want** each Reference card to show the full source path and file type,
**so that** I can manually verify the answer against the source file.

## Status

done

## Acceptance Criteria

**Given** a Reference includes `fullPath` and `fileType`
**When** the Reference card renders
**Then** both values are visible to the user
**And** the full path wraps cleanly instead of being truncated as the only visible copy.

**Given** a Reference path is long
**When** the user views it on desktop, tablet, or mobile
**Then** the path remains readable and copyable
**And** it does not overlap other UI elements.

**Given** a Reference has optional `page`, `section`, or `workbookSheet` metadata
**When** the Reference card renders
**Then** available locator metadata is shown clearly without implying unavailable precision.

## Tasks / Subtasks

- [x] **Task 1**: Strengthen reference card markup for full file-level details (AC: 1, 3)
  - [x] Keep reference rendering inside the same assistant article and existing `reference-section`.
  - [x] Ensure each card visibly labels and renders full path and file type, not only a partial path or tooltip.
  - [x] Render only locator metadata that exists: `workbookSheet`, `page`, and `section`.
  - [x] Do not add reference selection/details behavior; Story 4.4 owns selectable details.

- [x] **Task 2**: Add responsive wrapping and copyability guardrails for long paths (AC: 1, 2)
  - [x] Update CSS so very long Windows and POSIX paths wrap within the card at desktop, tablet, and mobile widths.
  - [x] Keep the path visible as real text with `user-select: text`; do not truncate the only visible copy.
  - [x] Prevent reference metadata chips, cards, and assistant articles from widening the page or overlapping adjacent UI.
  - [x] Preserve compact work-tool styling from the UX design: neutral surfaces, borders before shadows, restrained radius.

- [x] **Task 3**: Add regression tests for full reference-card content and layout contracts (AC: 1, 2, 3)
  - [x] Test that `fullPath` and `fileType` are visible in each rendered Reference card.
  - [x] Test that optional locator metadata appears only when supplied and absent metadata is not implied.
  - [x] Test long-path CSS guardrails by checking `overflow-wrap`, `user-select`, `min-width: 0`, and responsive breakpoints in `src/ui/chat-shell.css`.
  - [x] Keep existing Story 4.1 tests passing, including fail-closed behavior for grounded answers without valid references.

- [x] **Task 4**: Run validation and update story records (AC: 1, 2, 3)
  - [x] Run focused chat-shell tests.
  - [x] Run the full Vitest suite.
  - [x] Run TypeScript and lint checks.
  - [x] Update the Dev Agent Record, File List, Change Log, and sprint status after implementation.

## Dev Notes

### Architecture Constraints

- This is UI adapter work. Keep implementation in `src/ui/chat-shell.tsx`, `src/ui/chat-shell.css`, and `src/ui/chat-shell.test.tsx`.
- Do not change backend retrieval, validation, Gemini, prompt loading, indexing, or the `/api/agent/chat` response contract for this story.
- Reuse `Reference` from `src/domain/types.ts`. Required fields are `fullPath` and `fileType`; optional fields are `workbookSheet`, `page`, and `section`.
- Preserve the Story 4.1 fail-closed rule: a grounded `ok: true` answer with missing, empty, malformed, or whitespace-only answer/reference data must render as validation failure guidance, not as a source-backed answer.
- Preserve session-only history and the request contract. Browser-visible messages may carry UI reference metadata; `recentMessages` sent to the server must remain only `{ role, content }`.
- No new npm dependencies are required.

### Current Code State

- `src/ui/chat-shell.tsx` already stores validated assistant `references?: Reference[]` in visible/session messages.
- Reference cards are currently rendered in the answer article below a "References" heading, with path text and metadata lines like `Type: markdown`, `Sheet: ...`, `Page: ...`, and `Section: ...`.
- `src/ui/chat-shell.css` already contains `.reference-section`, `.reference-list`, `.reference-card`, `.reference-path`, and `.reference-metadata`.
- Existing CSS uses `overflow-wrap: anywhere`, `min-width: 0`, and responsive breakpoints at `1023px` and `767px`; keep and strengthen those contracts for reference cards.
- Existing tests in `src/ui/chat-shell.test.tsx` cover inline references, optional locator metadata, malformed reference fail-closed behavior, session persistence, keyboard message order, and responsive CSS basics.

### Implementation Guidance

- Prefer small markup/CSS refinements over a new component abstraction unless tests show the current map block has become hard to maintain.
- Make full path and file type visually scannable. A compact label/value structure is acceptable, but the full path must remain copyable text.
- Locator metadata must be precise: show `Sheet` only for `workbookSheet`, `Page` only when `page !== undefined`, and `Section` only when `section` is a non-empty string.
- Do not deduplicate references in this story. Story 4.3 owns multiple deduplicated references; backend currently deduplicates by `fullPath` plus locator before the UI receives references.
- Do not implement click/keyboard selection for cards in this story. Story 4.4 owns accessible reference details.
- Do not hide references behind a collapse, tooltip, copied-only affordance, or side panel. Inline cards remain the canonical answer-attached reference display.

### Previous Story Intelligence

- Story 4.1 added visible inline reference rendering and fixed review findings around preserving references across later submits.
- Story 4.1 changed malformed response references to fail closed with validation guidance; do not loosen that validation to make partial cards render.
- Story 4.1 restored valid stored messages even when persisted optional reference metadata is malformed; keep session loading backward compatible.
- Story 4.1 included the render index in reference card keys to avoid duplicate React key collisions; preserve stable key behavior.
- Last full validation after Story 4.1 passed: focused chat-shell tests, TypeScript, lint, and full Vitest regression.

### Files to Modify

| File | Change |
| --- | --- |
| `src/ui/chat-shell.tsx` | Refine reference card markup/labels for full path, file type, and optional locator metadata |
| `src/ui/chat-shell.css` | Strengthen path wrapping, copyability, card sizing, and responsive layout guardrails |
| `src/ui/chat-shell.test.tsx` | Add regression tests for full card fields, absent optional metadata, and CSS wrapping contracts |
| `_bmad-output/implementation-artifacts/sprint-status.yaml` | Workflow status updates |
| `_bmad-output/implementation-artifacts/4-2-display-full-file-level-reference-cards.md` | Dev record, task status, file list, change log |

### Do Not Touch

- `src/application/chat-service.ts`
- `src/application/retrieval-service.ts`
- `src/application/chat-envelope.ts`
- `src/domain/types.ts` unless a real type bug is discovered
- `app/api/agent/chat/route.ts`
- Gemini, prompt, parser, filesystem, and index adapters

### Testing Notes

- Focused test command: `npm test -- src/ui/chat-shell.test.tsx`.
- Full validation commands: `npm test`, `npx tsc --noEmit`, and `npm run lint`.
- Use React Testing Library assertions for visible text and CSS-file assertions for layout guardrails. Do not rely on jsdom layout measurements for wrapping.

### References

- [Epics: Story 4.2](../planning-artifacts/epics.md) - acceptance criteria for full file-level reference cards
- [Architecture Spine AD-9](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - structured `references[]` objects and required fields
- [Architecture Spine AD-10](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - session-only conversation
- [Architecture Spine AD-11](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - privacy-limited operational logging
- [Solution Design: Core Types](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md) - `AgentResponse` and `Reference` shape
- [UX Design: Reference Card](../planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md) - full path, file type, optional locators, compact styling
- [UX Experience: Reference Card](../planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md) - long paths wrap and remain copyable

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- RED focused tests: `npm test -- src/ui/chat-shell.test.tsx` - failed on missing explicit full-path/file-type labels and missing `.reference-path-value` CSS wrapping contracts.
- Focused tests: `npm test -- src/ui/chat-shell.test.tsx` - 26 passed.
- Full regression: `npm test` - 177 passed, 1 skipped.
- TypeScript: `npx tsc --noEmit` - passed.
- Lint: `npm run lint` - passed.

### Completion Notes List

- Refined inline Reference cards to use labeled `Full path`, `File type`, and optional locator fields while keeping cards attached to the answer.
- Kept optional locator metadata precise: sheet, page, and section render only when present.
- Strengthened long-path CSS with copyable visible path text, wrapping, `min-width: 0`, and card overflow guardrails.
- Added React and CSS regression coverage for full card content, absent optional metadata, and long-path layout contracts.
- Code review completed cleanly with zero decision-needed, patch, or deferred findings.

### Change Log

- 2026-07-01: Created Story 4.2 context for full file-level reference cards.
- 2026-07-01: Implemented full file-level reference card labels, wrapping guardrails, and regression tests.
- 2026-07-01: Code review completed cleanly; story marked done.

### File List

- `src/ui/chat-shell.tsx` (MODIFIED)
- `src/ui/chat-shell.css` (MODIFIED)
- `src/ui/chat-shell.test.tsx` (MODIFIED)
- `_bmad-output/implementation-artifacts/4-2-display-full-file-level-reference-cards.md` (NEW/MODIFIED)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (MODIFIED)
