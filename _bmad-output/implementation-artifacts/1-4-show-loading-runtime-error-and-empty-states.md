---
baseline_commit: 08d49c103696a5825ac8b98dde2d530616ce27ff
---

# Story 1.4: Show Loading, Runtime Error, And Empty States

Status: done

## Story

As an internal user,
I want clear states while the assistant is ready, generating, or unable to respond,
so that I understand what is happening without guessing.

## Acceptance Criteria

1. Given the chat has no messages, when the page is ready, then the UI shows a cold-ready state with the composer available and it does not block usage behind explanatory onboarding.
2. Given a question has been submitted, when the backend response is pending, then the UI shows a loading or streaming state using `aria-live="polite"` and the submitted question remains visible.
3. Given the UI receives a typed runtime error fixture or backend response such as `missing_folder`, `gemini_config`, `prompt_load`, `validation_failed`, or `index_unavailable`, when the response is rendered, then the UI shows a clear error panel with builder-oriented next-step text and fatal errors are announced assertively for assistive technology. Backend production of these typed errors may be completed by later stories that own each backend capability.

## Tasks / Subtasks

- [x] Preserve and verify the cold-ready empty state (AC: 1)
  - [x] Keep the existing cold-ready assistant card visible only when the browser-session message list is empty.
  - [x] Ensure the composer remains available and focused or immediately reachable.
  - [x] Avoid adding onboarding walls, marketing copy, login, upload, folder picker, or other blocked-start UI.
- [x] Add a pending assistant state for submitted requests (AC: 2)
  - [x] Render a visible loading/generating assistant row while the `/api/agent/chat` request is pending.
  - [x] Put the pending state inside or adjacent to a polite live region so assistive technology receives the update.
  - [x] Keep the submitted user question visible while the response is pending.
  - [x] Keep duplicate-submit protection from Story 1.3 intact.
- [x] Render typed runtime errors from the structured envelope (AC: 3)
  - [x] Parse the `AgentResponse` returned by `/api/agent/chat`.
  - [x] When `ok` is false and `error.code` is one of the known runtime codes, append an assistant error message instead of the normal placeholder response.
  - [x] Show builder-oriented next-step copy for at least `missing_folder`, `gemini_config`, `prompt_load`, `validation_failed`, and `index_unavailable`.
  - [x] Announce fatal runtime errors with `aria-live="assertive"` or an equivalent assertive role.
  - [x] Preserve the structured API envelope; do not invent backend retrieval, prompt loading, Gemini calls, or indexing in this story.
- [x] Add automated coverage for loading, empty, and runtime error states (AC: 1, 2, 3)
  - [x] Test cold-ready visibility with an empty message list and composer availability.
  - [x] Test pending request rendering with `aria-live="polite"` while a deferred response is unresolved.
  - [x] Test that the submitted user question remains visible during pending state.
  - [x] Test typed runtime error rendering and assertive announcement for representative codes.
- [x] Run validation before completion (AC: 1, 2, 3)
  - [x] Run `npm test`.
  - [x] Run `npm run lint`.
  - [x] Run `npm run build`.

## Dev Notes

### Architecture Requirements

- Continue using the single Next.js App Router TypeScript app. This story is UI state handling around the existing `/api/agent/chat` route; do not introduce a separate backend service. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-2---Single-Next.js-prototype-shell`]
- Preserve hexagonal dependency direction. React UI renders states; route handlers return envelopes; application services for retrieval, prompt loading, validation, and Gemini remain later work. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1---Hexagonal-dependency-direction`]
- Browser code must call internal app routes only and must not import `@google/genai`, read `GEMINI_API_KEY`, access filesystem folders, or perform retrieval. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-3---Server-only-Gemini-access`]
- Preserve the structured API envelope `{ ok, answer, references, unsupported, error, diagnostics }` and known typed errors in `src/domain/types.ts`. This story should render envelope errors without changing the contract shape. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#Consistency-Conventions`]
- Session-only conversation remains an invariant. Any loading or error result appended to visible history must stay in browser session state only. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-10---Session-only-conversation`]

### Existing Code To Preserve

- `src/ui/chat-shell.tsx` owns composer state, session history through `sessionStorage`, `useSyncExternalStore`, exact user-message preservation, duplicate-submit prevention, and `fetch("/api/agent/chat")`. Extend this component rather than replacing it.
- `src/ui/chat-shell.css` already defines compact cards, message list, status strip, and responsive shell. Add scoped state styles such as loading and error cards; keep the restrained work-tool visual system.
- `src/ui/chat-shell.test.tsx` already has a deferred response helper and covers cold ready, exact submission, same-session restore, recent messages, duplicate submit, and forbidden v1 surfaces. Extend these tests.
- `src/domain/types.ts` already defines `AgentResponse` and `ChatErrorCode`, including `missing_folder`, `gemini_config`, `prompt_load`, `validation_failed`, and `index_unavailable`.
- `app/api/agent/chat/route.ts` currently returns a placeholder success envelope and `invalid_request` errors. Do not add real typed backend production for later capabilities; UI tests can mock typed error envelopes.

### UX Requirements

- Cold ready state is the empty conversation state: focused composer, compact status strip, no onboarding wall. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#State-Patterns`]
- Generating state must keep the user question visible and show a loading row or streamed answer. A loading row is sufficient for this story because streaming is deferred unless cost is low. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#State-Patterns`]
- Runtime error panel must explain missing folder, Gemini configuration, prompt load, validation, or server failures with builder-oriented next steps and without exposing secrets or document content. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Component-Patterns`]
- Loading/streaming answer states use `aria-live="polite"` and fatal errors use assertive announcement. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Accessibility-Floor`]
- Error treatment uses danger surface/red; unsupported answers are warning treatment and belong to later stories. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md#Components`]

### Previous Story Intelligence

- Story 1.1 established the first-screen shell, compact visual system, seed structure, and validation commands.
- Story 1.2 established the typed chat request/response contract, route validation, exact visible user-question preservation, and server-only route access.
- Story 1.3 established browser `sessionStorage` history, assistant placeholder persistence, duplicate-submit prevention while pending, storage-failure fallback, and bounded `recentMessages`.
- Review fixes from Story 1.3 are important guardrails: do not reintroduce hydration-unsafe storage reads, unguarded storage writes, duplicate pending submits, or unbounded recent messages.

### Implementation Guidance

- Model visible assistant states without widening the backend contract unnecessarily. The persisted UI history can remain role/content based, with error/loading presentation derived from new UI-only message metadata if needed.
- A pending state does not need to be persisted to `sessionStorage`; if a request is pending during the current render, render a transient assistant card after the submitted user message.
- On a successful response, prefer `response.answer` when present; otherwise keep the existing placeholder copy because grounded answer generation is owned by later stories.
- On a failed HTTP status or `{ ok: false, error }` envelope, append an assistant error message using the typed code and builder next-step copy. Network exceptions should also become a clear error panel.
- Keep fatal error copy specific but non-secret-bearing, for example: "Gemini is not configured. Ask a builder to check the server settings."
- Do not implement unsupported answer panels, references, diagnostics side-panel behavior, retrieval, prompt reloading, validation repair, indexing, or Gemini calls in this story.

### Testing Requirements

- Use React Testing Library and Vitest, matching current tests.
- Use the existing deferred response helper to assert pending state before resolving the response.
- Mock `fetch` with success and typed error envelopes; no real network or backend capability is required.
- Assert accessible behavior through role/text where practical: loading state in a polite live region, runtime error panel with `role="alert"` or assertive live behavior.
- Run `npm test`, `npm run lint`, and `npm run build` before moving the story to review.

### References

- `_bmad-output/planning-artifacts/epics.md#Story-1.4-Show-Loading-Runtime-Error-And-Empty-States`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md`
- `_bmad-output/implementation-artifacts/1-3-preserve-session-only-conversation-history.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- 2026-07-01: Captured baseline commit `08d49c103696a5825ac8b98dde2d530616ce27ff`.
- 2026-07-01: Confirmed red phase with failing loading/error UI tests before implementation.
- 2026-07-01: `npm test` passed with 3 files and 19 tests.
- 2026-07-01: `npm run lint` passed.
- 2026-07-01: `npm run build` passed with Next.js 16.2.9.
- 2026-07-01: Code review completed with no patch/defer findings.

### Completion Notes List

- Added a transient polite loading card while chat requests are pending, keeping submitted user messages visible.
- Added typed runtime error rendering from the structured `AgentResponse` envelope with builder-oriented guidance and assertive announcement through `role="alert"`.
- Preserved session-only history and recent-message behavior by storing UI presentation metadata locally while still sending only `role/content` context.
- Extended chat shell tests for pending state and representative runtime error codes.

### File List

- `_bmad-output/implementation-artifacts/1-4-show-loading-runtime-error-and-empty-states.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `src/ui/chat-shell.css`
- `src/ui/chat-shell.test.tsx`
- `src/ui/chat-shell.tsx`

## Change Log

- 2026-07-01: Story created with implementation context.
- 2026-07-01: Started implementation and moved story to in-progress.
- 2026-07-01: Implemented loading and typed runtime error states and moved story to review.
- 2026-07-01: Code review approved and moved story to done.

## Senior Developer Review (AI)

Outcome: Approve

Review date: 2026-07-01

### Action Items

- None.

### Notes

- Reviewed the implementation against Story 1.4 acceptance criteria and the current diff.
- Clean review: no decision-needed, patch, or defer findings remained after triage.
- Final checks before review: `npm test`, `npm run lint`, and `npm run build` passed.
