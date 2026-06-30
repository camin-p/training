---
baseline_commit: 554d207788d0c40c1db1159b62bc02d3b5f07257
---

# Story 1.5: Render The Chat Shell Responsively And Accessibly

Status: done

## Story

As an internal user,
I want the chat interface to be usable across desktop, tablet, and mobile,
so that I can ask and review questions from common internal work devices.

## Acceptance Criteria

1. Given the viewport is at least `1024px` wide, when the chat page renders, then the main chat column is displayed with room for an optional reference or diagnostics side panel.
2. Given the viewport is between `768px` and `1023px`, when the chat page renders, then the chat uses a single-column layout and status content may wrap without overlapping messages or controls.
3. Given the viewport is below `768px`, when the user interacts with the composer and latest answer, then the composer remains reachable without covering the latest answer.
4. Given a keyboard-only user navigates the page, when they press `Tab` through controls, then focus moves through composer, submit, messages, and available message actions in a logical order and tap/click targets are at least `44px` by `44px`.

## Tasks / Subtasks

- [x] Refine responsive desktop, tablet, and mobile shell layout (AC: 1, 2, 3)
  - [x] Keep `>= 1024px` as a two-column grid with the chat as the primary column and a reserved optional reference/diagnostics panel.
  - [x] Ensure `768px-1023px` is a single-column chat layout where the status strip wraps cleanly and the side panel does not create horizontal overflow.
  - [x] Ensure `< 768px` keeps the composer in normal document flow near the bottom of the chat column so it remains reachable and does not cover the latest answer.
  - [x] Add stable responsive constraints for the chat page, message list, message cards, status strip, composer, and side panel to prevent text overlap or layout shifts.
- [x] Improve keyboard and accessibility semantics in the existing chat shell (AC: 4)
  - [x] Make messages keyboard-reachable in logical reading order without introducing custom tab order or positive `tabIndex`.
  - [x] Keep composer and submit button accessible names intact.
  - [x] Preserve loading `aria-live="polite"` and runtime error assertive behavior from Story 1.4.
  - [x] Ensure interactive controls and keyboard-reachable message surfaces have at least `44px` by `44px` hit targets.
- [x] Add automated coverage for responsive and keyboard accessibility expectations (AC: 1, 2, 3, 4)
  - [x] Test that the desktop reference/diagnostics panel is present and labeled as optional reserved space.
  - [x] Test message ordering and keyboard reachability through message articles and composer controls.
  - [x] Test class/DOM semantics that support the breakpoint contract without relying on real browser layout in jsdom.
  - [x] Add a stylesheet guard test for the `1024px`, `1023px`, and `767px` breakpoint rules and `44px` target constraints.
- [x] Run validation before completion (AC: 1, 2, 3, 4)
  - [x] Run `npm test`.
  - [x] Run `npm run lint`.
  - [x] Run `npm run build`.

## Dev Notes

### Architecture Requirements

- Continue using the single Next.js App Router TypeScript app. This story is UI responsiveness and accessibility polish around the existing `ChatShell`; do not add routes, services, authentication, folder picking, uploads, retrieval, references, diagnostics data, indexing, prompt loading, or Gemini calls. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-2---Single-Next.js-prototype-shell`]
- Preserve hexagonal dependency direction. React UI stays in `src/ui`; browser code still calls internal app routes only and must not read filesystem folders, secrets, or provider SDKs. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1---Hexagonal-dependency-direction`]
- Preserve session-only conversation behavior. Responsive changes must not alter `sessionStorage` persistence, bounded `recentMessages`, exact user-message preservation, duplicate-submit prevention, loading state, or typed runtime error rendering. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-10---Session-only-conversation`]
- Keep the optional desktop reference/diagnostics area as reserved UI space only. Real reference rendering and diagnostics are owned by later epics. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#Capability-To-Architecture-Map`]

### Existing Code To Preserve

- `src/ui/chat-shell.tsx` owns the root `<main>`, chat column, header/status strip, message list, transient loading card, composer, and placeholder side panel. Extend these elements instead of replacing the component.
- `src/ui/chat-shell.css` already has the intended breakpoint skeleton: desktop two-column grid by default, `max-width: 1023px` single-column with hidden side panel, and `max-width: 767px` mobile adjustments. Tighten these rules and add stable dimensions; do not convert to a new styling system.
- `src/ui/chat-shell.test.tsx` already covers first-screen rendering, focus on the composer, disabled submit, exact submission, session history, bounded context, duplicate-submit protection, pending loading state, typed runtime errors, Enter/Shift+Enter behavior, and forbidden v1 surfaces. Add tests without weakening existing coverage.
- `app/page.tsx` should continue rendering only `<ChatShell />`.

### UX Requirements

- Breakpoints are fixed by the UX spine: `>= 1024px` desktop chat plus optional right-side reference/diagnostic panel, `768px-1023px` single-column chat with wrapping status content, and `< 768px` mobile single-column where the composer remains reachable without covering the latest answer. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Responsive--Platform`]
- The UI must remain compact and verification-oriented: borders before shadows, restrained 4px/6px/8px radii, neutral work surfaces, no decorative gradients, no AI-purple treatment, and color only for state or interaction priority. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md#Brand--Style`]
- Accessibility floor: WCAG 2.2 AA target, keyboard navigation through composer, submit, message actions, and references in reading order, `aria-live="polite"` for loading, assertive fatal errors, text labels on error panels, and 44px minimum tap/click targets. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Accessibility-Floor`]
- The first viewport remains the usable chat surface. Do not add marketing, onboarding, login, signup, profile, role-selection, upload, folder picker, or admin prompt-editor surfaces. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Foundation`]

### Previous Story Intelligence

- Story 1.1 established the first-screen chat shell, compact visual system, seed folders, and validation commands.
- Story 1.2 established the typed `/api/agent/chat` request/response contract and exact visible user-question preservation.
- Story 1.3 established session-only browser history through `sessionStorage`, hydration-safe reads, storage-failure fallback, duplicate-submit prevention, and bounded `recentMessages`.
- Story 1.4 established transient polite loading, typed runtime error presentation, assertive runtime error announcements, and tests that should remain green.

### Implementation Guidance

- Use source order for focus order. If message cards must be keyboard reachable, use `tabIndex={0}` on the message article surfaces and keep them in DOM message order; do not use positive `tabIndex`.
- The existing side panel may stay hidden below `1024px`. On desktop it should remain labeled and visually secondary because later stories will populate it with references/diagnostics.
- Keep the composer in normal layout flow rather than fixed/sticky overlay behavior unless sufficient bottom padding is added and tested. The simplest safe path is normal flow at the end of `.chat-column`.
- Add `overflow-wrap: anywhere` or equivalent wrapping to message cards, status content, and code-like future path surfaces so long content cannot overlap neighboring UI.
- Use CSS media queries for breakpoint behavior. MDN documents media queries as the standard CSS mechanism for applying styles based on viewport characteristics. [Source: https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Media_queries]
- React Testing Library with jsdom cannot prove real visual layout. Use component tests for DOM semantics and stylesheet guard tests for critical CSS rules; manual/browser visual checks can be added later if a browser tool is introduced. Testing Library notes jsdom limitations around tab behavior and provides user-event helpers for keyboard perspectives. [Source: https://testing-library.com/docs/user-event/v13/]

### Testing Requirements

- Use Vitest and React Testing Library, matching existing tests.
- Add CSS guard tests by reading `src/ui/chat-shell.css` with Node `fs` in a Vitest test; assert breakpoint selectors and 44px/min-height constraints exist.
- Add DOM tests for labeled main, labeled side panel, message articles in order, keyboard reachability (`tabIndex=0` or naturally focusable controls), and accessible composer/submit names.
- Run `npm test`, `npm run lint`, and `npm run build` before moving the story to review.

### References

- `_bmad-output/planning-artifacts/epics.md#Story-1.5-Render-The-Chat-Shell-Responsively-And-Accessibly`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md`
- `_bmad-output/implementation-artifacts/1-4-show-loading-runtime-error-and-empty-states.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- 2026-07-01: Captured baseline commit `554d207788d0c40c1db1159b62bc02d3b5f07257`.
- 2026-07-01: Started implementation and moved story to in-progress.
- 2026-07-01: Confirmed red phase with 3 failing responsive/accessibility tests before implementation.
- 2026-07-01: `npm test` passed with 3 files and 22 tests.
- 2026-07-01: `npm run lint` passed.
- 2026-07-01: `npm run build` passed with Next.js 16.2.9.
- 2026-07-01: Code review identified one small responsive hardening patch; clamped message card max width to container width.
- 2026-07-01: Post-review `npm test`, `npm run lint`, and `npm run build` passed.
- 2026-07-01: Code review approved after patch and moved story to done.

### Completion Notes List

- Added keyboard reachability to chat message cards in DOM/message order without positive tab indexes.
- Tightened responsive shell CSS with stable min-width/min-height constraints and wrapping for status, messages, composer, and side panel content.
- Renamed the desktop side panel accessible label to make its optional reference/diagnostics purpose explicit.
- Added DOM and stylesheet guard tests for the responsive breakpoint contract, message reachability, optional side panel, and 44px target constraints.
- Addressed code review responsive hardening by explicitly clamping message card width to `min(760px, 100%)`.

### File List

- `_bmad-output/implementation-artifacts/1-5-render-the-chat-shell-responsively-and-accessibly.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `src/ui/chat-shell.css`
- `src/ui/chat-shell.test.tsx`
- `src/ui/chat-shell.tsx`

## Change Log

- 2026-07-01: Story created with implementation context.
- 2026-07-01: Implemented responsive and accessibility shell refinements and moved story to review.
- 2026-07-01: Addressed code review responsive hardening patch and moved story to done.

## Senior Developer Review (AI)

Outcome: Approve

Review date: 2026-07-01

### Action Items

- None.

### Notes

- Reviewed implementation against Story 1.5 acceptance criteria and the current diff.
- One responsive hardening patch was applied during review: message cards now clamp to `min(760px, 100%)` so narrow containers have an explicit width bound.
- Final checks after review: `npm test`, `npm run lint`, and `npm run build` passed.
