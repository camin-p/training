---
baseline_commit: 0d7edc4
---

# Story 4.1: Render Grounded Answers With Attached References

## Story

**As an** internal user,
**I want** source References to appear with the answer they support,
**so that** I can immediately see whether an answer is grounded.

## Status

done

## Acceptance Criteria

**Given** the backend returns a grounded answer with one or more References
**When** the answer is rendered
**Then** the answer text appears with a visible "References" section nearby
**And** references are not hidden in a collapsed footnote by default.

**Given** the backend returns a grounded answer with no References
**When** the response is rendered
**Then** the UI treats the response as invalid or error-like according to the validation state
**And** it does not present the answer as confidently source-backed.

**Given** the answer is displayed on mobile
**When** References are rendered
**Then** they appear directly below the answer they support.

## Tasks / Subtasks

- [x] **Task 1**: Preserve response metadata in visible assistant messages (AC: 1, 2, 3)
  - [x] Extend the chat-shell stored/visible assistant message shape to carry `references?: Reference[]` and an answer presentation state without changing the domain `ChatMessage` request contract.
  - [x] Keep session storage backward compatible with existing `{ role, content }` messages.
  - [x] Keep `recentMessages` sent to `/api/agent/chat` limited to `{ role, content }` only.

- [x] **Task 2**: Render grounded answer references inline with the supporting answer (AC: 1, 3)
  - [x] When `AgentResponse.ok === true` and `answer` exists with one or more `references`, render the answer text and a visible "References" section inside the same assistant article.
  - [x] Show each reference's `fullPath` and `fileType`; show optional `workbookSheet`, `page`, and `section` when present.
  - [x] Ensure the references are expanded by default, keyboard reachable as part of the message article, and directly below the answer on tablet/mobile.

- [x] **Task 3**: Treat grounded answers without references as validation-like UI failures (AC: 2)
  - [x] If `AgentResponse.ok === true`, `answer` exists, and `references` is empty or missing, render a runtime error-style assistant message instead of a normal source-backed answer.
  - [x] Use existing validation failure copy patterns; do not invent references or show the answer as confidently grounded.
  - [x] Preserve unsupported-answer behavior as existing cautious/placeholder behavior until later Epic 4 stories refine unsupported presentation.

- [x] **Task 4**: Add regression tests and CSS guardrails (AC: 1, 2, 3)
  - [x] Add React tests for grounded answer references shown near the answer, optional locator metadata, no collapsed reference footnote, and grounded-without-reference invalid state.
  - [x] Add/adjust CSS so reference cards use compact muted surfaces, wrap long paths with copyable visible text, and keep responsive single-column/mobile placement below the answer.
  - [x] Run focused chat-shell tests, full Vitest suite, TypeScript, and lint.

### Review Findings

- [x] [Review][Patch] Prior assistant references were erased on the next submit [`src/ui/chat-shell.tsx`] - preserved full stored messages for visible history and derived `{ role, content }` only for API `recentMessages`.
- [x] [Review][Patch] Malformed response references were silently filtered while still rendering a grounded answer [`src/ui/chat-shell.tsx`] - changed response handling to fail closed with validation guidance when returned references are missing or malformed.
- [x] [Review][Patch] Malformed persisted reference metadata could discard the whole session [`src/ui/chat-shell.tsx`] - restored valid stored messages and stripped invalid optional reference metadata per message.
- [x] [Review][Patch] Whitespace-only grounded answers could render as blank source-backed answers [`src/ui/chat-shell.tsx`] - require non-whitespace answer text before rendering as grounded.
- [x] [Review][Patch] Duplicate reference locations could produce duplicate React keys [`src/ui/chat-shell.tsx`] - included the render index in the reference card key.

## Dev Notes

### Architecture Constraints

- This is UI adapter work. Keep reference rendering in `src/ui/chat-shell.tsx` and `src/ui/chat-shell.css`.
- Do not change the backend answer pipeline, retrieval scoring, validation/repair behavior, or `src/application/chat-envelope.ts` unless tests reveal a real contract issue.
- `src/domain/types.ts` already defines `Reference` and `AgentResponse`; reuse these types. No new npm dependencies are required.
- Preserve session-only conversation history. The browser may store UI metadata for rendering, but requests to the server must remain stateless and include only recent `{ role, content }` messages.
- Keep privacy behavior intact: do not log or expose source excerpts, raw chunks, prompt text, answer drafts, or credentials.

### Current Code State

- `src/ui/chat-shell.tsx` currently stores visible messages as `ChatMessage` plus `presentation?: "runtime-error"`.
- Successful responses currently append only `agentResponse.answer ?? ASSISTANT_PLACEHOLDER`, so `AgentResponse.references` is ignored.
- Runtime errors already render as `role="alert"` using `runtimeErrorGuidance`, including validation failure guidance.
- `src/ui/chat-shell.css` already provides responsive single-column behavior below `1024px`, hides the desktop side panel, and uses `overflow-wrap: anywhere`.
- `src/domain/types.ts` reference shape is:

```typescript
type Reference = {
  fullPath: string;
  fileType: "pdf" | "docx" | "markdown" | "excel" | "image";
  workbookSheet?: string;
  page?: number;
  section?: string;
};
```

### Implementation Guidance

- Add a UI-specific message shape rather than expanding the domain `ChatMessage` type. `ChatMessage` is the API request/history contract and should stay `{ role, content }`.
- Keep stored message parsing permissive enough to load old messages without metadata. Validate optional `references` defensively before rendering.
- A source-backed answer is valid for this story only when `agentResponse.answer` is present and `agentResponse.references.length > 0`.
- The reference section should be inside the same assistant article as the answer, immediately after answer text. Do not rely only on the existing desktop side panel.
- Reference paths must be full visible text, wrapping with CSS; do not truncate the only visible copy or place it only in a tooltip.
- Keep Epic 4 scope tight: story 4.2 will improve full card detail, story 4.3 handles dedupe display expectations, and story 4.4 handles selectable detail overlays.

### Previous Story Intelligence

- Story 3.6 created `src/application/chat-envelope.ts` and wired `/api/agent/chat` to return `{ ok, answer, references, unsupported, error, diagnostics }`.
- `referencesFromChunks()` already deduplicates references by full path plus locator metadata before the UI receives them.
- Story 3.6 code review fixed route logging privacy leakage; do not reintroduce logging of question text, answer text, source excerpts, or prompt content.
- Full validation after story 3.6 passed: focused route/envelope tests, `npx tsc --noEmit`, full `npm test`, and `npm run lint`.

### Files to Modify

| File | Change |
| --- | --- |
| `src/ui/chat-shell.tsx` | Store and render response references with source-backed assistant messages; invalid grounded-without-reference state |
| `src/ui/chat-shell.test.tsx` | React regression coverage for inline references and invalid no-reference answer |
| `src/ui/chat-shell.css` | Reference section/card styling and wrapping/responsive guardrails |
| `_bmad-output/implementation-artifacts/sprint-status.yaml` | Workflow status updates |
| `_bmad-output/implementation-artifacts/4-1-render-grounded-answers-with-attached-references.md` | Dev record, task status, file list, change log |

### Do Not Touch

- `src/application/chat-service.ts`
- `src/application/retrieval-service.ts`
- `src/application/chat-envelope.ts`
- `app/api/agent/chat/route.ts` unless a contract regression is discovered
- Gemini adapters, prompt loaders, parser adapters, and index adapters

### Testing Notes

- Framework: Vitest with React Testing Library.
- Existing focused test command: `npm test -- src/ui/chat-shell.test.tsx`.
- Also run `npm test`, `npx tsc --noEmit`, and `npm run lint`.
- Tests should verify visible UI text and article structure instead of CSS implementation details where possible.

### References

- [Epics: Story 4.1](../planning-artifacts/epics.md) - acceptance criteria for attached references
- [Architecture Spine AD-9](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - references are structured response objects
- [Architecture Spine AD-10](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - session-only conversation
- [Architecture Spine AD-11](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - privacy-limited operational logging
- [Solution Design: Core Types](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md) - `AgentResponse` and `Reference` shape
- [UX Design: Components](../planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md) - assistant answer and reference card treatment

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- RED focused tests: `npm test -- src/ui/chat-shell.test.tsx` - failed on missing inline References and no-reference invalid state.
- Focused tests: `npm test -- src/ui/chat-shell.test.tsx` - 20 passed.
- TypeScript: `npx tsc --noEmit` - passed.
- Lint: `npm run lint` - passed.
- Full regression: `npm test` - 171 passed, 1 skipped.
- Code review focused tests: `npm test -- src/ui/chat-shell.test.tsx` - 24 passed.
- Code review TypeScript: `npx tsc --noEmit` - passed.
- Code review lint: `npm run lint` - passed.
- Code review full regression: `npm test` - 175 passed, 1 skipped.

### Completion Notes List

- Extended chat-shell stored/visible assistant messages to preserve validated `Reference[]` metadata while keeping server-bound recent messages limited to `{ role, content }`.
- Rendered a visible inline "References" section inside the same assistant answer article, including full path, file type, and optional sheet/page/section metadata.
- Added defensive reference validation for network/session payloads and backward-compatible session history loading.
- Treated grounded `answer` responses without valid references as validation-like runtime error messages instead of source-backed answers.
- Added React regression coverage for inline references, optional locator metadata, expanded-by-default references, invalid no-reference answers, and preserved keyboard article order.
- Added compact reference card CSS with wrapping, copyable full paths, and responsive placement below the answer.
- Code review fixed reference metadata preservation across subsequent submits, fail-closed malformed response references, safe persisted-history sanitation, whitespace-only answer handling, and duplicate reference key stability.

### Change Log

- 2026-07-01: Implemented inline grounded references for Story 4.1 and addressed code review findings.

### File List

- `src/ui/chat-shell.tsx` (MODIFIED)
- `src/ui/chat-shell.test.tsx` (MODIFIED)
- `src/ui/chat-shell.css` (MODIFIED)
- `_bmad-output/implementation-artifacts/4-1-render-grounded-answers-with-attached-references.md` (NEW/MODIFIED)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (MODIFIED)
