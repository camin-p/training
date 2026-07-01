---
baseline_commit: a4ac80096e7e6d5344f7b4880cd1dcff0f06aff3
---

# Story 4.5: Distinguish Grounded, Unsupported, And Failed Answers

## Story

**As an** internal user,
**I want** grounded answers, unsupported answers, and validation failures to look and read differently,
**So that** I do not confuse cautious failure with verified information.

## Status

done

## Acceptance Criteria

**Given** an answer is grounded and has References
**When** it is rendered
**Then** it uses normal assistant-answer treatment with visible References.

**Given** an answer is unsupported
**When** it is rendered
**Then** it uses warning treatment and copy such as "I cannot confirm that from the available files."
**And** it does not show fabricated References.

**Given** validation fails after repair
**When** the result is rendered
**Then** the UI shows a clear failure response such as "The answer did not pass validation."
**And** no fabricated fallback answer is shown.

---

## Tasks / Subtasks

- [x] Task 1: Add `unsupported` presentation type to `StoredMessage`
  - [x] 1.1 Extend `StoredMessage.presentation` union in `chat-shell.tsx` to include `"unsupported"`
  - [x] 1.2 Verify `"runtime-error"` remains unchanged for validation-failed and config errors

- [x] Task 2: Handle `agentResponse.unsupported` in submit handler
  - [x] 2.1 Add branch: if `agentResponse.unsupported` is set → create `StoredMessage` with `presentation: "unsupported"` and content from `agentResponse.unsupported.message` (no `references`)
  - [x] 2.2 Branch must sit BEFORE the `agentResponse.ok` check so an unsupported response is never misclassified
  - [x] 2.3 Do not carry `references` into the unsupported message

- [x] Task 3: Render unsupported messages with warning styling
  - [x] 3.1 Add `.warning-card` CSS class using `var(--warning-surface)` background and `var(--warning)` border and author-label color
  - [x] 3.2 In `renderAssistantCard`, apply `.warning-card` when `msg.presentation === "unsupported"`
  - [x] 3.3 Author label for unsupported state reads "Unsupported" in warning color
  - [x] 3.4 Suppress reference section entirely for `presentation === "unsupported"` (automatic — no references on StoredMessage)

- [x] Task 4: Verify validation-failed error path renders correctly
  - [x] 4.1 Confirm `agentResponse.error?.code === "validation_failed"` renders `.error-card` with `runtimeErrorGuidance.validation_failed` — "The answer did not pass validation. No fallback answer was shown."
  - [x] 4.2 Confirm the existing fail-closed rule (ok: true + missing answer or missing refs → runtime-error) remains intact
  - [x] 4.3 No changes to `.error-card` styles are needed

- [x] Task 5: Tests
  - [x] 5.1 Test: `agentResponse.unsupported` set → warning card rendered, no reference section
  - [x] 5.2 Test: `agentResponse.unsupported.message` appears in rendered output
  - [x] 5.3 Test: grounded path still renders normally (regression — 191 passed)
  - [x] 5.4 Test: `agentResponse.error.code === "validation_failed"` → error card rendered (existing test)
  - [x] 5.5 Full regression: `npm test` — 191 passed, 1 skipped

### Review Findings

- [x] [Review][Defer] `activeReference` stale focusKey on chat clear [`src/ui/chat-shell.tsx:283`] — deferred, pre-existing issue not introduced by this diff

---

## Dev Notes

### Architecture Constraints

- This is UI adapter work. Stay in `src/ui/chat-shell.tsx`, `src/ui/chat-shell.css`, `src/ui/chat-shell.test.tsx`.
- Do NOT modify `src/domain/types.ts` — `AgentResponse` already has `unsupported` and `error` fields; `StoredMessage` is local to `chat-shell.tsx`.
- Do NOT change backend retrieval, validation, Gemini, prompt loading, indexing, or `/api/agent/chat` response contract.
- No new npm dependencies.
- Preserve AD-10: `recentMessages` sent to server stays `{ role, content }` only.
- Preserve AD-9: only validated `Reference` data already attached to a message is ever shown.
- Architecture invariant AD-8 (validate before return, one repair) is backend-owned; the UI only renders the result.

### Current Code State

**`StoredMessage` type (chat-shell.tsx):**
```ts
type StoredMessage = ChatMessage & {
  presentation?: "runtime-error";
  references?: Reference[];
};
```
`"runtime-error"` maps to `.error-card` (danger/red). No `"unsupported"` type exists yet.

**Current response handler flow (simplified):**
```
fetch /api/agent/chat
  agentResponse = json()
  hasValidReferences = Array.isArray(refs) && refs.every(isReference)
  responseReferences = hasValidReferences ? dedupeReferences(refs) : []
  answerText = answer?.trim() ?? ""

  if (agentResponse.ok) {
    // Fail-closed: ok:true but answer/refs malformed → runtime-error
    if (typeof answer === "string" && (!answerText || responseReferences.length === 0)) {
      → presentation: "runtime-error", content: runtimeErrorGuidance.validation_failed
    }
    // Normal grounded path
    → presentation: undefined, content: answer, references: responseReferences
  } else {
    // error path — NOT YET SHOWN but assumed to follow
    → presentation: "runtime-error", content: runtimeErrorGuidance[error.code]
  }
```

**`agentResponse.unsupported` is NOT checked anywhere** — it falls through to the error or grounded path incorrectly. This is the gap story 4.5 closes.

**`runtimeErrorGuidance.validation_failed`** already reads:
```
"The answer did not pass validation. No fallback answer was shown."
```
This copy satisfies AC-3 ("The answer did not pass validation."). No change needed.

**CSS variables available (globals.css):**
- `var(--warning)` — warning orange, use for border + author label color
- `var(--warning-surface)` — light orange background
- `var(--danger)` — danger red (already used in `.error-card`)
- `var(--danger-surface)` — light red background (already used in `.error-card`)
- `var(--accent)` — teal, used for grounded eyebrow (`.answer-state`)

### Implementation Guidance

**Step 1 — Extend `StoredMessage`:**
```ts
type StoredMessage = ChatMessage & {
  presentation?: "runtime-error" | "unsupported";
  references?: Reference[];
};
```

**Step 2 — Add unsupported branch BEFORE the `agentResponse.ok` check:**
```ts
if (agentResponse.unsupported) {
  const assistantMessage: StoredMessage = {
    role: "assistant",
    presentation: "unsupported",
    content: agentResponse.unsupported.message || "I cannot confirm that from the available files."
  };
  setSessionMessages([...latestMessages, assistantMessage]);
  return;
}
```
No `references` on this message — do not pass them even if `agentResponse.references` is populated.

**Step 3 — CSS for `.warning-card`** (add to `chat-shell.css` near `.error-card`):
```css
.warning-card {
  border-color: var(--warning);
  background: var(--warning-surface);
}

.warning-card .message-author {
  color: var(--warning);
}
```

**Step 4 — Render branch** (in the JSX where `presentation === "runtime-error"` maps to `.error-card`):
```tsx
className={`assistant-card ${
  msg.presentation === "runtime-error" ? "error-card"
  : msg.presentation === "unsupported" ? "warning-card"
  : ""
}`}
```

**Step 5 — Author label for unsupported:**
The author label currently reads "Assistant" for normal and "Assistant" (in danger color) for runtime-error. For unsupported, render "Unsupported" as the author label text. The `.warning-card .message-author` CSS rule handles the color.

**Step 6 — Suppress references for unsupported:**
The reference section currently renders when `msg.references && msg.references.length > 0`. Because the unsupported `StoredMessage` never has `references`, this is automatic — no extra guard needed.

### What Must Be Preserved (Do Not Break)

| Existing behavior | Where enforced |
|---|---|
| Grounded path: ok:true + answer + refs → normal card | `if (agentResponse.ok)` branch |
| Fail-closed: ok:true + missing answer or refs → runtime-error | Inside `if (agentResponse.ok)` before grounded path |
| Error path: ok:false + error.code → runtime-error + error guidance | `else` branch |
| Reference deduplication | `dedupeReferences()` call, unchanged |
| Reference validation | `isReference()` check, unchanged |
| Session-only history: recentMessages is `{role, content}[]` only | Already enforced, do not change |
| No references on runtime-error messages | No `references` field on those `StoredMessage` objects |

### Files to Modify

| File | Change |
|---|---|
| `src/ui/chat-shell.tsx` | Extend `StoredMessage` type, add unsupported branch, update JSX className and author label |
| `src/ui/chat-shell.css` | Add `.warning-card` and `.warning-card .message-author` rules |
| `src/ui/chat-shell.test.tsx` | Add tests for unsupported rendering, validation-failed rendering; preserve all existing tests |
| `_bmad-output/implementation-artifacts/sprint-status.yaml` | Workflow status updates |
| `_bmad-output/implementation-artifacts/4-5-distinguish-grounded-unsupported-and-failed-answers.md` | Dev record |

### Do Not Touch

- `src/domain/types.ts` — types already correct
- Any backend file under `src/adapters/`, `src/application/`, `/api/`
- `prompts/`, `knowledge-folders/`, `.cache/`
- `src/ui/chat-shell.test.tsx` existing tests — add, never remove or weaken

### Testing Notes

Run focused before full regression:
```
npm test -- src/ui/chat-shell.test.tsx
npm test
npx tsc --noEmit
npm run lint
```

Key test scenarios:
1. `agentResponse = { ok: false, references: [], unsupported: { reason: "no_relevant_source", message: "I cannot confirm that from the available files." } }` → renders `.warning-card`, author = "Unsupported", no reference section
2. `agentResponse.unsupported.message` present → that message text appears in rendered output
3. `agentResponse = { ok: true, answer: "...", references: [...valid refs] }` → renders normal `.assistant-card` (regression)
4. `agentResponse = { ok: false, references: [], error: { code: "validation_failed", message: "..." } }` → renders `.error-card`
5. Full regression: all 188+ tests pass, 1 skipped (same as Story 4.4 baseline)

### Previous Story Intelligence

Story 4.4 added keyboard/mouse reference card interaction and inline detail panels. Key learnings:
- Use valid semantic HTML (buttons for interactive controls, dl/dt/dd for metadata)
- Accessible labels matter — reviewers caught duplicate filename accessibility gaps
- `.error-card` and `.message-author` CSS patterns are established — follow same shape for `.warning-card`
- 188 passed, 1 skipped is the current regression baseline

### References

- `src/ui/chat-shell.tsx` — all changes land here
- `src/ui/chat-shell.css` — add `.warning-card` near `.error-card`
- `src/domain/types.ts` — `AgentResponse`, `ChatErrorCode` (read-only reference)
- UX `DESIGN.md` — Colors: `var(--warning)` / `var(--warning-surface)` for unsupported, `var(--danger)` / `var(--danger-surface)` for validation failure
- UX `DESIGN.md` — Components: "Unsupported answer panel — should read as caution, not failure"; "Error panel — Uses danger-surface and danger for validation failure after repair"
- Story 3.4 (done) — backend returns `unsupported` field for insufficient-source answers
- Story 3.6 (done) — `AgentResponse` envelope contract; `unsupported.message` is user-visible
- Story 4.4 (done) — baseline commit `a4ac800`

---

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

- Baseline commit: `a4ac80096e7e6d5344f7b4880cd1dcff0f06aff3`
- Story started: sprint status moved to `in-progress`.
- RED focused tests: `npm test -- src/ui/chat-shell.test.tsx` — 3 new tests failed as expected.
- One test fixed: `queryByRole("heading", {name:"References"})` scoped to article to avoid matching side-panel heading.
- GREEN focused tests: `npm test -- src/ui/chat-shell.test.tsx` — 40 passed.
- Full regression: `npm test` — 191 passed, 1 skipped.
- TypeScript: `npx tsc --noEmit` — passed.
- Lint: `npm run lint` — passed.

### Completion Notes List

- Extended `StoredMessage` and `VisibleMessage` presentation union to include `"unsupported"`.
- Updated `sanitizeStoredMessage` to restore `"unsupported"` presentation from session storage.
- Added `agentResponse.unsupported` branch in `submitQuestion` before the `ok` check, using server message with fallback copy.
- Unsupported messages carry no `references` — reference section suppressed automatically.
- Added `.warning-card` and `.warning-card .message-author` CSS rules using `var(--warning)` / `var(--warning-surface)`.
- Author label renders "Unsupported" for warning presentation; `role="alert"` kept only for `runtime-error`.
- Grounded path, fail-closed rule, validation-failed error path, and session contract all preserved unchanged.
- Added 3 new tests; full regression baseline rises from 188 to 191 passed.

### Change Log

- 2026-07-01: Created Story 4.5 context file.
- 2026-07-01: Implemented unsupported answer rendering with warning treatment.

### File List

- `src/ui/chat-shell.tsx` (MODIFIED)
- `src/ui/chat-shell.css` (MODIFIED)
- `src/ui/chat-shell.test.tsx` (MODIFIED)
- `_bmad-output/implementation-artifacts/4-5-distinguish-grounded-unsupported-and-failed-answers.md` (NEW/MODIFIED)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (MODIFIED)
