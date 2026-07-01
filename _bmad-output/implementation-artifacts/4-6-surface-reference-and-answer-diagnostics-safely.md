---
baseline_commit: 8d3bb8763a379b15cc994600ca8f239541dc7430
---

# Story 4.6: Surface Reference And Answer Diagnostics Safely

Status: done

## Story

As a builder,
I want safe diagnostics about references and retrieval results,
so that I can evaluate prototype quality without exposing sensitive content.

## Acceptance Criteria

1. **Given** the backend returns diagnostics (retrieved count, skipped source count, prompt reload status) **When** a chat response is rendered **Then** the UI shows compact operational diagnostics in the answer area **And** diagnostics do not expose secrets or full document content.

2. **Given** an answer includes References **When** diagnostics are available **Then** the diagnostics help distinguish source-backed answers from unsupported or failed states **And** diagnostics remain visually secondary to the answer and References.

3. **Given** no diagnostics are returned **When** the answer is rendered **Then** the UI still renders answer state and References correctly with no diagnostic strip shown.

## Tasks / Subtasks

- [x] Task 1 — Extend `StoredMessage` and `VisibleMessage` to carry optional diagnostics (AC: #1, #3)
  - [x] Add `diagnostics?: { retrievedCount?: number; skippedSourceCount?: number; promptReloaded?: boolean }` to `StoredMessage`
  - [x] Add same optional field to `VisibleMessage` (it spreads from StoredMessage so may be automatic)
  - [x] Extend `sanitizeStoredMessage` to restore diagnostics from session storage, validating each field type

- [x] Task 2 — Capture diagnostics from `agentResponse` in `submitQuestion` (AC: #1, #3)
  - [x] In the grounded success branch (where `assistantMessage` is built with `answer`), attach safe diagnostics: `retrievedCount`, `skippedSourceCount`, `promptReloaded`
  - [x] In the unsupported branch, attach diagnostics if present (AC says diagnostics help distinguish states)
  - [x] Do NOT attach diagnostics to runtime-error messages
  - [x] Validate diagnostics fields are numeric/boolean before storing (safety: never store raw strings from the response)

- [x] Task 3 — Render diagnostics strip below the message content (AC: #1, #2)
  - [x] Add `.answer-diagnostics` section after the `<p>` content, before the `<section class="reference-section">` (if any)
  - [x] Only render if `message.diagnostics` exists and has at least one defined field
  - [x] Show each defined field as a compact pill: "X sources retrieved", "X sources skipped", "Prompts reloaded"
  - [x] Diagnostics section must be visually muted (secondary) — use `var(--ink-secondary)` / `var(--ink-muted)`

- [x] Task 4 — Add CSS for `.answer-diagnostics` (AC: #1, #2)
  - [x] Small, muted, horizontal flex strip
  - [x] Individual pills with light border, no heavy chrome

- [x] Task 5 — Tests (AC: all)
  - [x] Test: grounded answer with diagnostics renders retrieved count pill
  - [x] Test: grounded answer without diagnostics renders no diagnostic strip
  - [x] Test: unsupported answer with diagnostics renders diagnostics strip
  - [x] Test: runtime-error answer never renders diagnostic strip
  - [x] Regression: all 191 existing tests still pass (now 196 passed, +5 new)

## Dev Notes

### Architecture Constraints — Do Not Violate

- **UI adapter boundary only.** All changes stay in `src/ui/chat-shell.tsx`, `src/ui/chat-shell.css`, `src/ui/chat-shell.test.tsx`. Do NOT modify `src/domain/types.ts`, `src/application/chat-envelope.ts`, or any backend file.
- **No new npm dependencies.**
- **AD-10 preserved:** `recentMessages` sent to server stays `{ role, content }` only — diagnostics are read-only display data, never sent back.
- **AD-11 (privacy):** Diagnostics MUST only show counts and booleans. Never display `fullPath`, file names, or any raw string from the server's diagnostics. The fields `retrievedCount`, `skippedSourceCount`, `promptReloaded` are safe — they are counts and booleans.
- **AD-9 preserved:** References rendering path unchanged.

### Current Backend Diagnostics Shape

`AgentResponse.diagnostics` (from `src/domain/types.ts:31-35`):
```typescript
diagnostics?: {
  retrievedCount?: number;
  skippedSourceCount?: number;
  promptReloaded?: boolean;
}
```

`chat-envelope.ts` currently populates:
- `retrievedCount` = always set = `result.chunks.length` (number of retrieved chunks, can be 0)
- `promptReloaded` = set only if `"promptReloaded" in result`
- `skippedSourceCount` = defined in type but NOT currently populated by `chat-envelope.ts`; may be undefined in practice; handle gracefully

### Current StoredMessage Type (chat-shell.tsx:27-30)

```typescript
type StoredMessage = ChatMessage & {
  presentation?: "runtime-error" | "unsupported";
  references?: Reference[];
};
```

Add `diagnostics` field here. Also add to `VisibleMessage` (line 21-25) if not already spread automatically.

### sanitizeStoredMessage Pattern (chat-shell.tsx:154-176)

Current pattern checks field types before restoring. Follow same pattern for diagnostics:
```typescript
// Only restore if it's a plain object with valid field types
if (candidate.diagnostics && typeof candidate.diagnostics === "object") {
  const d = candidate.diagnostics as Partial<{retrievedCount: number; skippedSourceCount: number; promptReloaded: boolean}>;
  const safeDiagnostics: StoredMessage["diagnostics"] = {};
  if (typeof d.retrievedCount === "number") safeDiagnostics.retrievedCount = d.retrievedCount;
  if (typeof d.skippedSourceCount === "number") safeDiagnostics.skippedSourceCount = d.skippedSourceCount;
  if (typeof d.promptReloaded === "boolean") safeDiagnostics.promptReloaded = d.promptReloaded;
  if (Object.keys(safeDiagnostics).length > 0) sanitizedMessage.diagnostics = safeDiagnostics;
}
```

### Where to Capture Diagnostics in submitQuestion

Current flow (chat-shell.tsx:347-438):
1. `agentResponse.unsupported` → unsupported branch (line 386) — ATTACH diagnostics here
2. `agentResponse.ok` with valid answer + references → grounded success (line 409) — ATTACH diagnostics here
3. `agentResponse.ok` with bad answer/no references → fail-closed as runtime-error (line 402) — NO diagnostics
4. `!agentResponse.ok` → backend error (line 416) — NO diagnostics
5. `catch` → network error (line 427) — NO diagnostics

Safe capture pattern:
```typescript
const safeDiagnostics = (() => {
  const d = agentResponse.diagnostics;
  if (!d || typeof d !== "object") return undefined;
  const result: StoredMessage["diagnostics"] = {};
  if (typeof d.retrievedCount === "number") result.retrievedCount = d.retrievedCount;
  if (typeof d.skippedSourceCount === "number") result.skippedSourceCount = d.skippedSourceCount;
  if (typeof d.promptReloaded === "boolean") result.promptReloaded = d.promptReloaded;
  return Object.keys(result).length > 0 ? result : undefined;
})();
```

Then pass to the message: `const assistantMessage: StoredMessage = { ..., diagnostics: safeDiagnostics }`.

### JSX Placement

Insert after `<p>{message.content}</p>` and before the `{message.role === "assistant" && message.references...}` block. Only render when `message.diagnostics` is defined and has at least one defined field:

```tsx
{message.diagnostics && (
  Object.values(message.diagnostics).some(v => v !== undefined)
) ? (
  <div className="answer-diagnostics" aria-label="Answer diagnostics">
    {message.diagnostics.retrievedCount !== undefined ? (
      <span className="diagnostics-pill">{message.diagnostics.retrievedCount} sources retrieved</span>
    ) : null}
    {message.diagnostics.skippedSourceCount !== undefined ? (
      <span className="diagnostics-pill">{message.diagnostics.skippedSourceCount} sources skipped</span>
    ) : null}
    {message.diagnostics.promptReloaded ? (
      <span className="diagnostics-pill">Prompts reloaded</span>
    ) : null}
  </div>
) : null}
```

### CSS Pattern

Follow the muted, secondary visual pattern. Do NOT use warning or danger colors for diagnostics — they are informational, not alerts:

```css
.answer-diagnostics {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.diagnostics-pill {
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 2px 8px;
  color: var(--ink-secondary);
  font-size: 12px;
  line-height: 1.45;
}
```

### Test Patterns

Follow established test patterns in `src/ui/chat-shell.test.tsx`. Tests mock `fetch` to return a given `AgentResponse`. Locate existing tests for reference rendering and unsupported rendering as models.

Key assertions:
- `expect(screen.getByText(/sources retrieved/)).toBeInTheDocument()` for retrieved count
- `expect(screen.queryByText(/sources retrieved/)).not.toBeInTheDocument()` for absent diagnostics
- The diagnostic strip must NOT appear for `presentation === "runtime-error"` messages

### Previous Story Patterns to Reuse

From story 4.5 (`4-5-distinguish-grounded-unsupported-and-failed-answers.md`):
- `StoredMessage` extension follows the same pattern: add optional typed field, extend `sanitizeStoredMessage`, extend `submitQuestion` branches
- CSS additions follow `.error-card` / `.warning-card` shape for new classes
- Test structure: 3-5 focused test cases + regression check that full suite stays at 191+ passing
- Author label, `role="alert"` — no changes needed for diagnostics (diagnostics are not alerts)

### Regression Invariants

These paths MUST remain unchanged:
- Grounded path: renders `answer`, `references`, correct CSS class
- Unsupported path: renders `presentation: "unsupported"`, `.warning-card`, no references
- Error path: renders `presentation: "runtime-error"`, `.error-card`, no references
- Network catch: same error card with network message
- Session restore: `sanitizeStoredMessage` must still correctly restore all prior fields
- `recentMessages` sent to server: never includes `diagnostics` or `references` or `presentation` (only `{ role, content }`)
- `activeReference` keyboard close behavior unchanged
- Fail-closed rule preserved: `ok: true` with empty answer OR no references → runtime-error (not diagnostics)

### Project Structure Notes

- All files under `src/ui/` only
- No new files needed
- `chat-shell.tsx` is a single-component file — add new types inline, no separate type files
- CSS stays in `chat-shell.css` — no CSS modules or Tailwind for UI components (established pattern)

### References

- `AgentResponse.diagnostics` type: `src/domain/types.ts:31-35`
- `chat-envelope.ts` diagnostics population: `src/application/chat-envelope.ts:50-54`
- `StoredMessage` type: `src/ui/chat-shell.tsx:27-30`
- `sanitizeStoredMessage` pattern: `src/ui/chat-shell.tsx:154-176`
- `submitQuestion` branches: `src/ui/chat-shell.tsx:386-425`
- `.warning-card` CSS pattern (established in 4.5): `src/ui/chat-shell.css:129-136`
- AD-11 privacy rule: architecture ARCHITECTURE-SPINE.md
- Previous story baseline: 191 passed, 1 skipped

### Review Findings

- [x] [Review][Patch] Diagnostics JSX lacks `presentation !== "runtime-error"` guard — tampered session storage could render diagnostics on error cards [src/ui/chat-shell.tsx:529]
- [x] [Review][Patch] Diagnostics strip renders before references section, violating AC#2 "visually secondary to answer and References" — moved after reference section [src/ui/chat-shell.tsx:529]

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — implementation straightforward, no unexpected obstacles.

### Completion Notes List

- Added `MessageDiagnostics` type alias (retrievedCount, skippedSourceCount, promptReloaded)
- Extended `StoredMessage` and `VisibleMessage` with optional `diagnostics` field
- Extended `sanitizeStoredMessage` to safely restore diagnostics from session storage (validates numeric/boolean types, rejects strings)
- Added `safeDiagnostics` IIFE extraction in `submitQuestion` — attached to grounded and unsupported branches; NOT attached to runtime-error or network-catch branches
- Added `.answer-diagnostics` flex strip JSX with three conditional pills: "N sources retrieved", "N sources skipped", "Prompts reloaded"
- Guarded rendering with `Object.values(message.diagnostics).some(v => v !== undefined)` — no empty strip rendered
- Added `.answer-diagnostics` and `.diagnostics-pill` CSS using `var(--border-subtle)`, `var(--ink-secondary)` — muted, visually secondary
- 5 new focused tests added; full suite: 196 passed, 1 skipped (was 191+1)
- TypeScript: clean. Lint: clean.

### File List

- `src/ui/chat-shell.tsx` — MODIFIED
- `src/ui/chat-shell.css` — MODIFIED
- `src/ui/chat-shell.test.tsx` — MODIFIED
- `_bmad-output/implementation-artifacts/4-6-surface-reference-and-answer-diagnostics-safely.md` — MODIFIED
- `_bmad-output/implementation-artifacts/sprint-status.yaml` — MODIFIED
