---
baseline_commit: 1c0e2a7f5d81230e8501e39a0f6fc501e7d62016
---

# Story 1.2: Compose And Submit A Plain-Text Question

Status: done

## Story

As an internal user,
I want to type and submit a natural-language question,
so that I can ask the assistant about the configured knowledge folder.

## Acceptance Criteria

1. Given the chat composer is empty, when the page loads, then the composer is focused or immediately reachable by keyboard and the submit action is disabled.
2. Given the user enters a non-empty question, when the user submits the question, then the question is added to the visible conversation exactly as entered and the app sends the question to the backend chat route using the internal API contract.
3. Given the composer supports keyboard input, when the user presses `Enter` in single-line mode, then the question is submitted, and when the user presses `Shift+Enter`, a line break is inserted instead.

## Tasks / Subtasks

- [x] Add the internal chat request contract and route adapter (AC: 2)
  - [x] Define a typed request shape for plain-text question submission in `src/domain/types.ts`.
  - [x] Add `app/api/agent/chat/route.ts` that validates the request, returns the existing structured API envelope, and does not call Gemini or retrieval yet.
  - [x] Ensure the route is server-side only and returns a typed error for invalid or empty questions.
- [x] Implement composer submission behavior in the chat shell (AC: 1, 2, 3)
  - [x] Focus the composer on first render or keep it immediately reachable in the first tab stop.
  - [x] Preserve the submitted question exactly as entered in visible user-message history.
  - [x] Send the question to `/api/agent/chat` through the internal API contract.
  - [x] Submit on `Enter` when the composer is in single-line mode and keep `Shift+Enter` as a newline.
  - [x] Clear the composer only after a valid submit has captured the exact message.
- [x] Add automated coverage for the submission flow (AC: 1, 2, 3)
  - [x] Test disabled empty submit and focus/reachability behavior.
  - [x] Test exact visible preservation of the submitted question, including surrounding spaces or line breaks where entered.
  - [x] Test `Enter` submit and `Shift+Enter` newline behavior.
  - [x] Test that the backend route receives the internal request contract.
- [x] Run validation before completion (AC: 1, 2, 3)
  - [x] Run `npm test`.
  - [x] Run `npm run lint`.
  - [x] Run `npm run build`.

## Dev Notes

### Architecture Requirements

- Preserve the single Next.js App Router TypeScript app. Add the chat route under `app/api/agent/chat/route.ts`; do not introduce a separate backend service. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-2---Single-Next.js-prototype-shell`]
- Keep hexagonal dependency direction: UI and route handlers are adapters; shared request/response shapes live in `src/domain/`; application orchestration will be added in later stories. Do not put provider, filesystem, retrieval, or prompt logic in the browser component. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1---Hexagonal-dependency-direction`]
- Browser code must call the internal app route only. It must not import `@google/genai`, read `GEMINI_API_KEY`, or fabricate a direct provider call. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-3---Server-only-Gemini-access`]
- Use the structured API envelope `{ ok, answer, references, unsupported, error, diagnostics }` already seeded in `src/domain/types.ts`. Never return raw provider responses to the browser. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#Consistency-Conventions`]
- Story 1.2 owns plain-text question submission only. Retrieval, session storage, loading/streaming states, references, unsupported answers, prompt loading, and Gemini calls are later stories. The route can return a safe placeholder response through the envelope after accepting the request. [Source: `_bmad-output/planning-artifacts/epics.md#Epic-1-First-Screen-Grounded-Chat-Shell`]

### Existing Code To Preserve

- `src/ui/chat-shell.tsx` currently renders the first-screen chat, disabled empty submit button, status strip, cold-ready assistant card, and desktop side panel. Extend this component instead of replacing the shell.
- `src/ui/chat-shell.css` already implements compact neutral work-tool styling and responsive desktop/tablet/mobile behavior. Add only scoped styles for user messages or submission state as needed.
- `src/ui/chat-shell.test.tsx` already covers first-screen rendering, disabled/enabled send behavior, and forbidden v1 surfaces. Extend these tests rather than creating a parallel test surface.
- `src/domain/types.ts` already defines `Reference` and `AgentResponse`; add request/error types there so route and UI share the contract.

### UX Requirements

- Composer behavior must match the experience spine: plain-text entry, disabled submit for empty questions, `Enter` submits in single-line mode, `Shift+Enter` inserts a line break, and the submitted user message is preserved exactly as visible conversation history. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Component-Patterns`]
- Keep the page as a usable chat surface with no login, signup, profile, role selection, onboarding wall, upload affordance, or folder picker. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Foundation`]
- Maintain the work-tool visual direction: neutral surfaces, restrained borders, semantic color only, no decorative gradients, no AI-purple treatment, and tap/click targets of at least 44px. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md#Brand-&-Style`]
- The composer must be focused or immediately reachable by keyboard on page load; focus order should remain logical for keyboard-only users. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Accessibility-Floor`]

### Previous Story Intelligence

- Story 1.1 established the app baseline, UI shell, CSS tokens, seed structure, and test commands. Reuse those patterns.
- Review fixes from Story 1.1 removed future-story implementation copy from visible UI and made the submit button enable when text is present. Do not reintroduce visible implementation/how-to copy or disable non-empty submission.
- Backend-only packages such as `@google/genai`, parsers, and `chokidar` remain deferred. Story 1.2 should not add them.

### Testing Requirements

- Add or update unit/component tests with React Testing Library and Vitest.
- Mock `fetch` in UI tests to assert `POST /api/agent/chat` receives JSON using the typed contract.
- Add route tests if practical; otherwise cover request validation through a small unit helper or direct route invocation.
- Run `npm test`, `npm run lint`, and `npm run build` before moving the story to review.

### References

- `_bmad-output/planning-artifacts/epics.md#Story-1.2-Compose-And-Submit-A-Plain-Text-Question`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md`
- `_bmad-output/implementation-artifacts/1-1-open-first-screen-chat-without-authentication.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- 2026-06-30: Captured baseline commit `1c0e2a7f5d81230e8501e39a0f6fc501e7d62016`.
- 2026-06-30: `npm test` passed with 3 files and 8 tests.
- 2026-06-30: `npm run lint` passed.
- 2026-06-30: `npm run build` passed with Next.js 16.2.9.
- 2026-06-30: Code review identified malformed `recentMessages` validation gap; patched route validation and shared error typing.
- 2026-06-30: Review fix revalidated with `npm test` passing with 3 files and 9 tests.
- 2026-06-30: Review fix revalidated with `npm run lint`.
- 2026-06-30: Review fix revalidated with `npm run build`.

### Completion Notes List

- Added a typed plain-text chat request contract and a server-side `/api/agent/chat` route that validates non-empty questions and returns the structured API envelope.
- Implemented composer autofocus, exact user-message preservation, valid-submit clearing, and internal API submission from the chat shell.
- Added `Enter` submit handling while preserving `Shift+Enter` for multiline input.
- Extended component tests and added route tests for request validation and the internal API contract.
- Addressed review finding by validating optional recent-message context and tightening `AgentResponse.error.code` to known chat error codes.

### File List

- `_bmad-output/implementation-artifacts/1-2-compose-and-submit-a-plain-text-question.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `app/api/agent/chat/route.test.ts`
- `app/api/agent/chat/route.ts`
- `next-env.d.ts`
- `src/domain/types.ts`
- `src/ui/chat-shell.css`
- `src/ui/chat-shell.test.tsx`
- `src/ui/chat-shell.tsx`

## Change Log

- 2026-06-30: Story created with implementation context.
- 2026-06-30: Implemented plain-text question submission and moved story to review.
- 2026-06-30: Addressed code review finding and moved story to done.

## Senior Developer Review (AI)

Outcome: Approve

Review date: 2026-06-30

### Action Items

- [x] [Review][Patch] Validate optional `recentMessages` in the chat route before accepting the request.

### Notes

- The route now rejects malformed recent-message context through the typed `invalid_request` envelope.
- Final checks: `npm test`, `npm run lint`, and `npm run build` passed.
