---
baseline_commit: 027775ce091a3ff83ede7c5d81d225c8a19ca927
---

# Story 1.3: Preserve Session-Only Conversation History

Status: done

## Story

As an internal user,
I want my visible conversation to remain during the active browser session,
so that I can keep context while evaluating answers without creating persistent chat records.

## Acceptance Criteria

1. Given a user has submitted one or more questions in the current browser session, when the chat UI re-renders during that session, then previous user and assistant messages remain visible.
2. Given the user starts a new browser session, when the chat page is opened, then previous conversation history is not loaded from server-side persistent storage and the backend does not create saved chat records for v1.

## Tasks / Subtasks

- [x] Persist visible chat history in browser session state only (AC: 1, 2)
  - [x] Store user and assistant messages in `sessionStorage` using a scoped key for the chat shell.
  - [x] Hydrate the visible message list from `sessionStorage` on client render without introducing server-side conversation persistence.
  - [x] Keep submitted user question text exactly as entered when saving and restoring history.
- [x] Include assistant responses in the session-visible conversation (AC: 1)
  - [x] Render the existing placeholder/success API response as an assistant message after a successful submit.
  - [x] Save restored assistant messages alongside user messages so both roles survive client re-renders in the same browser session.
  - [x] Keep the cold-ready card visible only as the empty-conversation state.
- [x] Send recent session messages to the stateless backend contract (AC: 2)
  - [x] Build `recentMessages` from the current browser-session messages before each request.
  - [x] Ensure `/api/agent/chat` remains stateless and does not write chat records to files, caches, cookies, local storage, or server memory.
  - [x] Preserve the existing route validation for malformed `recentMessages`.
- [x] Add automated coverage for session-only behavior (AC: 1, 2)
  - [x] Test that submitted user and assistant messages remain visible after unmount/remount in the same test session.
  - [x] Test that a cleared/new session starts with no previous conversation messages.
  - [x] Test that the chat request includes recent session messages and that the backend route remains a stateless envelope responder.
- [x] Run validation before completion (AC: 1, 2)
  - [x] Run `npm test`.
  - [x] Run `npm run lint`.
  - [x] Run `npm run build`.

### Review Findings

- [x] [Review][Patch] Avoid sessionStorage lazy hydration mismatch [`src/ui/chat-shell.tsx`]
- [x] [Review][Patch] Guard sessionStorage writes against blocked storage or quota errors [`src/ui/chat-shell.tsx`]
- [x] [Review][Patch] Prevent duplicate or out-of-order submits while a request is pending [`src/ui/chat-shell.tsx`]
- [x] [Review][Patch] Bound recentMessages sent to the stateless backend [`src/ui/chat-shell.tsx`]

## Dev Notes

### Architecture Requirements

- Session-only conversation is a named architecture invariant: visible conversation history belongs in browser session state only. Server requests must remain stateless except for client-provided recent messages, shared prompt cache, and shared retrieval index. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-10---Session-only-conversation`]
- Keep the single Next.js App Router TypeScript app. Do not introduce a database, server-side session store, auth identity, saved chat library, or separate service for this story. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-2---Single-Next.js-prototype-shell`]
- Preserve hexagonal dependency direction. UI/session display state stays in the React adapter. The route handler remains an adapter returning the structured envelope; it must not own conversation storage. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1---Hexagonal-dependency-direction`]
- Continue using the existing structured API envelope `{ ok, answer, references, unsupported, error, diagnostics }` and the typed `ChatRequest` / `ChatMessage` shapes in `src/domain/types.ts`. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#Consistency-Conventions`]

### Existing Code To Preserve

- `src/ui/chat-shell.tsx` currently owns composer state, visible user messages, `Enter` / `Shift+Enter` behavior, and the `fetch("/api/agent/chat")` call. Extend this component rather than replacing the chat shell.
- `src/ui/chat-shell.css` already styles `.assistant-card`, `.user-card`, `.message-list`, and responsive layout. Add scoped styles only if the restored/assistant message states need them.
- `src/ui/chat-shell.test.tsx` already mocks `fetch` and verifies exact user-message preservation, keyboard submit behavior, and forbidden v1 surfaces. Extend these tests instead of creating a parallel component harness.
- `app/api/agent/chat/route.ts` already validates `question` and optional `recentMessages` and returns a placeholder success envelope. This story should keep it stateless and only adjust it if tests reveal a contract gap.
- `app/api/agent/chat/route.test.ts` already covers request validation and malformed recent-message rejection. Add a statelessness-oriented assertion where practical, but do not add filesystem or persistence behavior.

### UX Requirements

- Conversation history is session-visible only in v1; there is no saved chat library. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Interaction-Primitives`]
- A user message preserves the submitted question exactly as visible conversation history for the active browser session. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Component-Patterns`]
- Keep the first viewport as the usable chat surface. Do not add login, signup, profile, role selection, onboarding wall, upload affordance, folder picker, or a chat-history management UI. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Foundation`]
- Keep the cold-ready state compact and non-blocking. Once restored messages exist, the message list should show conversation content rather than treating the session as empty. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#State-Patterns`]

### Previous Story Intelligence

- Story 1.1 established the app baseline, compact work-tool styling, seed structure, and validation commands.
- Story 1.2 added the typed chat request contract, `/api/agent/chat`, exact visible preservation of submitted user questions, and route validation for optional `recentMessages`.
- Review feedback from Story 1.2 tightened malformed `recentMessages` validation. Do not weaken the role/content checks while adding session history.
- Backend-only packages (`@google/genai`, parsers, `chokidar`) remain deferred. This story should not add dependencies for storage, retrieval, Gemini, prompt reload, or indexing.

### Implementation Guidance

- Prefer a small discriminated message model in the UI, such as `{ id, role, content }`, where role matches the existing domain `ChatMessage` roles.
- Use `sessionStorage`, not `localStorage`, cookies, IndexedDB, filesystem writes, server globals, or route-level memory.
- Guard `sessionStorage` access behind client-side effects or safe browser checks so server rendering/build remains valid.
- Parse stored history defensively. If stored JSON is missing or malformed, fall back to an empty message list rather than crashing the chat page.
- Generate stable client-side IDs for rendering, but send only role/content as `recentMessages` in the request contract.
- Current backend success responses do not include an answer yet. Rendering a concise placeholder assistant message is acceptable for this story because grounded answers are owned by later epics; do not imply real retrieval or Gemini generation.

### Testing Requirements

- Use React Testing Library and Vitest, matching the existing test style.
- Mock `fetch` and `sessionStorage` behavior through the jsdom environment; reset session state between tests.
- Verify same-session restoration by submitting a message, waiting for the assistant placeholder, unmounting, then rendering `ChatShell` again.
- Verify new-session behavior by clearing `sessionStorage` before render and asserting no previous user/assistant conversation appears.
- Verify `recentMessages` contains the current session messages before the new question is sent.
- Run `npm test`, `npm run lint`, and `npm run build` before moving the story to review.

### References

- `_bmad-output/planning-artifacts/epics.md#Story-1.3-Preserve-Session-Only-Conversation-History`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-10---Session-only-conversation`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md`
- `_bmad-output/implementation-artifacts/1-2-compose-and-submit-a-plain-text-question.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- 2026-06-30: Captured baseline commit `027775ce091a3ff83ede7c5d81d225c8a19ca927`.
- 2026-06-30: Confirmed red phase with failing `src/ui/chat-shell.test.tsx` session-history tests before implementation.
- 2026-06-30: `npm test` passed with 3 files and 13 tests.
- 2026-06-30: `npm run lint` passed.
- 2026-06-30: `npm run build` passed with Next.js 16.2.9.
- 2026-07-01: Code review found hydration, storage-write, duplicate-submit, and recent-message bound issues; all patched.
- 2026-07-01: Review fixes revalidated with `npm test` passing with 3 files and 16 tests.
- 2026-07-01: Review fixes revalidated with `npm run lint`.
- 2026-07-01: Review fixes revalidated with `npm run build`.

### Completion Notes List

- Added browser `sessionStorage` persistence for visible user and assistant messages using a scoped chat-shell key.
- Restored same-session user and assistant messages on client render and kept the cold-ready card only for an empty conversation.
- Sent current browser-session messages as `recentMessages` while keeping `/api/agent/chat` stateless and without saved conversation identifiers.
- Added component tests for same-session restore, new-session reset, and recent-message request context.
- Added route coverage that accepts client-provided recent messages without returning a saved conversation record.
- Addressed review findings by switching to a hydration-safe session history store, guarding storage writes, disabling submit while a request is pending, and bounding `recentMessages` to the latest 20 messages.

### File List

- `_bmad-output/implementation-artifacts/1-3-preserve-session-only-conversation-history.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `app/api/agent/chat/route.test.ts`
- `src/ui/chat-shell.css`
- `src/ui/chat-shell.test.tsx`
- `src/ui/chat-shell.tsx`

## Change Log

- 2026-06-30: Story created with implementation context.
- 2026-06-30: Implemented session-only conversation history and moved story to review.
- 2026-07-01: Addressed code review findings and moved story to done.

## Senior Developer Review (AI)

Outcome: Approve

Review date: 2026-07-01

### Action Items

- [x] [Review][Patch] Avoid sessionStorage lazy hydration mismatch.
- [x] [Review][Patch] Guard sessionStorage writes against blocked storage or quota errors.
- [x] [Review][Patch] Prevent duplicate or out-of-order submits while a request is pending.
- [x] [Review][Patch] Bound `recentMessages` sent to the stateless backend.

### Notes

- Blind Hunter and Edge Case Hunter review layers completed; Acceptance Auditor could not run because the subagent hit its usage limit.
- Review fixes were applied and revalidated.
- Final checks: `npm test`, `npm run lint`, and `npm run build` passed.
