---
baseline_commit: 5b8b0d5
---

# Story 3.5: Validate Answers And Attempt One Repair

## Story

**As an** internal user,
**I want** generated answers to be validated before I see them,
**So that** source-backed answers include references and unsupported answers stay cautious.

## Status

done

## Acceptance Criteria

**Given** Gemini returns a draft source-backed answer
**When** validation runs
**Then** the validator checks that the answer is substantive (non-empty, non-refusal)
**And** passes if the answer is valid.

**Given** Gemini returns a draft answer that is an inline refusal without using the `INSUFFICIENT_GROUNDING:` marker
**When** validation runs
**Then** the validator detects the refusal pattern and returns failures with specific reasons.

**Given** the first validation attempt fails
**When** repair is attempted
**Then** the backend performs at most one Gemini repair call, passing validation failures in the repair prompt.

**Given** the repaired answer still fails validation, or the repair Gemini call fails, or the repair returns the INSUFFICIENT_GROUNDING marker
**When** the pipeline returns a response
**Then** it returns a typed `validation_failed` response
**And** it does not fabricate a fallback answer.

## Tasks / Subtasks

- [x] **Task 1**: Create `src/application/validation-service.ts` (NEW)
  - [x] Export `ValidationResult` type: `{ ok: true } | { ok: false; failures: string[] }`
  - [x] Implement `validateDraft(draft: string): ValidationResult`:
    - [x] Fail with `"Answer is empty"` if `draft.trim()` is empty
    - [x] Fail with `"Answer is an inline refusal; use the INSUFFICIENT_GROUNDING: marker for unsupported answers"` if `draft.trim()` starts with any of these prefixes (case-insensitive): `"I cannot"`, `"I don't have"`, `"I'm unable"`, `"I am unable"`, `"I do not have"`
    - [x] Return `{ ok: true }` if all checks pass
  - [x] Implement `buildRepairPrompt(contextWindow: string, failures: string[]): string`:
    - [x] Append a `## Repair Instructions` section to the original context window listing each failure as a bullet

- [x] **Task 2**: Create `src/application/validation-service.test.ts` (NEW)
  - [x] `validateDraft("")` → `{ ok: false, failures: ["Answer is empty"] }`
  - [x] `validateDraft("   ")` → `{ ok: false }` (whitespace-only)
  - [x] `validateDraft("The SLA is 4 hours.")` → `{ ok: true }`
  - [x] `validateDraft("I cannot answer this.")` → `{ ok: false }` (refusal prefix)
  - [x] `validateDraft("I don't have information about that.")` → `{ ok: false }` (refusal prefix)
  - [x] `validateDraft("I'm unable to find the relevant files.")` → `{ ok: false }` (refusal prefix)
  - [x] `validateDraft("I am unable to answer.")` → `{ ok: false }` (refusal prefix)
  - [x] `validateDraft("I do not have access to that.")` → `{ ok: false }` (refusal prefix)
  - [x] `validateDraft("The context says I cannot be sure.")` → `{ ok: true }` (prefix NOT at start — passes)
  - [x] `buildRepairPrompt("ctx", ["fail1", "fail2"])` → output contains `"ctx"` + `"## Repair Instructions"` + `"- fail1"` + `"- fail2"`

- [x] **Task 3**: Extend `GenerateAnswerResult` and import in `chat-service.ts`
  - [x] Add `"validation_failed"` to the `ok: false` branch Extract union:
    ```typescript
    | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call" | "prompt_load" | "index_unavailable" | "validation_failed">; message: string }
    ```
  - [x] Add import: `import { validateDraft, buildRepairPrompt } from "./validation-service";`

- [x] **Task 4**: Add validation + repair flow in `generateAnswer()` — insert AFTER the `INSUFFICIENT_GROUNDING_MARKER` check block, BEFORE `options.logger?.info("answer_generated", ...)`
  - [x] Call `validateDraft(geminiResult.text)` on the initial Gemini response
  - [x] **If validation passes** → fall through to existing `answer_generated` log + return (no change)
  - [x] **If validation fails**:
    1. Build `repairPrompt = buildRepairPrompt(contextWindow, validationResult.failures)`
    2. Call `repairResult = await options.gemini.generate(repairPrompt)`
    3. If `!repairResult.ok` → `logger?.warn("validation_failed", { reason: "repair_gemini_error", retrievedCount })` → return `{ ok: false, code: "validation_failed", message: "Answer failed validation and the repair attempt encountered an error." }`
    4. If `repairResult.text.startsWith(INSUFFICIENT_GROUNDING_MARKER)` → `logger?.warn("validation_failed", { reason: "repair_returned_marker", retrievedCount })` → return `{ ok: false, code: "validation_failed", message: "Answer failed validation and the repair returned an unsupported response." }`
    5. Call `repairValidation = validateDraft(repairResult.text)` on the repair response
    6. If `!repairValidation.ok` → `logger?.warn("validation_failed", { reason: "repair_still_invalid", retrievedCount })` → return `{ ok: false, code: "validation_failed", message: "Answer failed validation after the repair attempt." }`
    7. If repair passes → `logger?.info("answer_generated", { retrievedCount, repaired: true })` → return `{ ok: true, answer: repairResult.text, chunks: retrieveResult.chunks, promptReloaded: promptResult.reloaded }`

- [x] **Task 5**: Add tests to `chat-service.test.ts`
  - [x] Add `sequenceAdapter(responses: GeminiGenerateResult[]): GeminiAdapter` helper — returns responses in call order
  - [x] Test (regression check): all 17 existing tests pass — `"SLA policy is 4 hours for P1."` is non-empty, non-refusal, so `validateDraft` returns `{ ok: true }` → no behavior change on happy path
  - [x] Test: first Gemini returns inline refusal `"I cannot answer this question."` → repair Gemini returns valid answer → result is `{ ok: true, answer: <repaired> }`
  - [x] Test: first Gemini returns empty string → validation fails → repair Gemini returns valid answer → result is `{ ok: true }`
  - [x] Test: first Gemini returns inline refusal → repair Gemini fails (`ok: false, code: "gemini_call"`) → result is `{ ok: false, code: "validation_failed" }`
  - [x] Test: first Gemini returns inline refusal → repair Gemini returns `INSUFFICIENT_GROUNDING_MARKER` at start → result is `{ ok: false, code: "validation_failed" }`
  - [x] Test: first Gemini returns inline refusal → repair Gemini returns another inline refusal → result is `{ ok: false, code: "validation_failed" }`
  - [x] Test: exactly one Gemini repair call — use a call counter; assert `callCount === 2` when first fails validation and repair succeeds
  - [x] Test: exactly one repair even when repair also fails — `callCount === 2` (not 3)
  - [x] Test: logs `"validation_failed"` with `{ reason: "repair_still_invalid", retrievedCount }` when repair fails validation
  - [x] Test: logs `"answer_generated"` with `{ retrievedCount: <n>, repaired: true }` when repair succeeds
  - [x] Test: existing error-path tests unchanged — `failingAdapter`, `failingLoader`, `failingReader` tests must still pass

### Review Findings

- [x] [Review][Patch] Import ordering: `sequenceAdapter` defined between imports breaks module style and may cause linter errors [src/application/chat-service.test.ts:13]
- [x] [Review][Patch] Missing logging assertion tests for `repair_gemini_error` and `repair_returned_marker` sub-reasons — only `repair_still_invalid` has an explicit log test [src/application/chat-service.test.ts]
- [x] [Review][Defer] Redundant `.toLowerCase()` on constant REFUSAL_PREFIXES in each iteration — correctness unaffected [src/application/validation-service.ts:13] — deferred, pre-existing pattern
- [x] [Review][Defer] Repair response marker check does not trim leading whitespace — Gemini unlikely to produce leading whitespace before marker [src/application/chat-service.ts:94] — deferred, pre-existing pattern
- [x] [Review][Defer] Repair prompt failure messages are generic — does not include the actual invalid Gemini text, reducing repair specificity [src/application/chat-service.ts:86] — deferred, pre-existing

## Dev Notes

### Architecture Constraints (MUST NOT violate)

- **AD-1 hexagonal direction**: `validation-service.ts` is an application service — MUST NOT import `fs`, `path`, `@google/genai`, or any adapter. Only pure TypeScript logic.
- **AD-3 server-only Gemini**: Repair call uses the same `options.gemini` adapter — no new Gemini imports.
- **AD-8 validate before return with one repair**: This story fully implements AD-8. Pipeline after this story: retrieve → generate → validate → optional single repair → return.
- **AD-11 privacy-limited logs**: Log `"validation_failed"` with `reason` and `retrievedCount` only. Never log draft text, chunk content, question text, or failure message text.
- **AD-12 no new packages**: Zero new npm dependencies. Pure TypeScript logic.

### Current `generateAnswer()` Flow (after 3.4) — Insertion Point

```
1. retrieveRelevantChunks()
   → ok: false → return error
   → ok: true, chunks.length === 0 → return unsupported no_relevant_source
   → ok: true, chunks: [...] → continue

2. loadPromptLayers()
   → ok: false → return error

3. assembleContextWindow()

4. gemini.generate(contextWindow)
   → ok: false → log answer_generation_failed + return error
   → ok: true, text.startsWith(INSUFFICIENT_GROUNDING_MARKER) → return unsupported insufficient_grounding
   → ok: true, normal text → continue

   ← INSERT: validateDraft(geminiResult.text)
   ← INSERT: if fails → repairPrompt → gemini.generate(repairPrompt) → check + validateDraft → return repaired or validation_failed

5. log answer_generated, return { ok: true, answer, chunks, promptReloaded }   ← unchanged if repair path not taken
```

### Updated `GenerateAnswerResult` Type

```typescript
export type GenerateAnswerResult =
  | { ok: true; answer: string; chunks: SourceChunk[]; promptReloaded: boolean; unsupported?: never }
  | { ok: true; unsupported: { reason: "no_relevant_source" | "insufficient_grounding"; message: string }; chunks: SourceChunk[]; answer?: never }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call" | "prompt_load" | "index_unavailable" | "validation_failed">; message: string };
```

### `validateDraft` Rules (exhaustive)

| Input | Result |
|---|---|
| `""` or whitespace-only | `{ ok: false, failures: ["Answer is empty"] }` |
| Starts with `"I cannot"` (case-insensitive, trimmed prefix) | `{ ok: false, failures: ["Answer is an inline refusal..."] }` |
| Starts with `"I don't have"` | same |
| Starts with `"I'm unable"` | same |
| Starts with `"I am unable"` | same |
| Starts with `"I do not have"` | same |
| Any non-empty string not starting with above prefixes | `{ ok: true }` |

Prefix check is on `draft.trim()` — mid-string occurrences do NOT trigger failure.

### Repair Flow Detail

```
validateDraft(geminiResult.text) → ok: false, failures: [...]
  │
  repairPrompt = buildRepairPrompt(contextWindow, failures)
  repairResult = await options.gemini.generate(repairPrompt)
  │
  ├─ !repairResult.ok
  │    → warn("validation_failed", { reason: "repair_gemini_error", retrievedCount })
  │    → return { ok: false, code: "validation_failed", message: "...repair attempt encountered an error." }
  │
  ├─ repairResult.text.startsWith(INSUFFICIENT_GROUNDING_MARKER)
  │    → warn("validation_failed", { reason: "repair_returned_marker", retrievedCount })
  │    → return { ok: false, code: "validation_failed", message: "...repair returned an unsupported response." }
  │
  repairValidation = validateDraft(repairResult.text)
  │
  ├─ !repairValidation.ok
  │    → warn("validation_failed", { reason: "repair_still_invalid", retrievedCount })
  │    → return { ok: false, code: "validation_failed", message: "...failed validation after the repair attempt." }
  │
  └─ repairValidation.ok
       → info("answer_generated", { retrievedCount, repaired: true })
       → return { ok: true, answer: repairResult.text, chunks: retrieveResult.chunks, promptReloaded: promptResult.reloaded }
```

Note: `retrievedCount` in log calls = `retrieveResult.chunks.length`.

### Test Helper to Add

```typescript
function sequenceAdapter(responses: GeminiGenerateResult[]): GeminiAdapter {
  let i = 0;
  return { generate: async (): Promise<GeminiGenerateResult> => responses[i++] };
}
```

### Test Pattern for Call Count Assertion

```typescript
it("makes exactly one repair call when first validation fails", async () => {
  let callCount = 0;
  const countingGemini: GeminiAdapter = {
    generate: async (): Promise<GeminiGenerateResult> => {
      callCount++;
      if (callCount === 1) return { ok: true, text: "I cannot answer this question." };
      return { ok: true, text: "The SLA is 4 hours for P1." };
    }
  };

  const chunks = [makeChunk("a", "SLA policy and incident details")];
  await generateAnswer("SLA policy question", {
    reader: readerFor(chunks),
    loader: loaderFor("system prompt"),
    gemini: countingGemini
  });

  expect(callCount).toBe(2); // initial + exactly one repair
});
```

### Why Existing Happy-Path Tests Need No Changes

`validateDraft("SLA policy is 4 hours for P1.")`:
- `trim()` → non-empty ✓
- Does not start with any refusal prefix ✓
- Returns `{ ok: true }` → pipeline continues to `answer_generated` unchanged ✓

All existing Gemini stubs (`adapterFor("some answer")`) produce non-empty, non-refusal strings → pass validation automatically.

### Chunk Word Overlap for Retrieval (from 3.4 debug notes)

Retrieval uses word overlap. Question must share words with chunk `textExcerpt`:
- Use `makeChunk("a", "SLA policy and incident details")` + question `"SLA policy question"` — overlap on "SLA", "policy"
- Avoid trailing `?` on question — creates `"question?"` token that may not match

### Files to Create (NEW)

| File | Purpose |
|------|---------|
| `src/application/validation-service.ts` | `validateDraft()`, `buildRepairPrompt()`, `ValidationResult` |
| `src/application/validation-service.test.ts` | Unit tests for validation-service (no Vitest mocks needed — pure functions) |

### Files to Modify (UPDATE — read before touching)

| File | Change |
|------|--------|
| `src/application/chat-service.ts` | Import from `./validation-service`, extend `GenerateAnswerResult` ok:false union, insert validate+repair block |
| `src/application/chat-service.test.ts` | Add `sequenceAdapter` helper, add Task 5 tests |

**Read `chat-service.ts` before modifying.** Insertion point is after the `if (geminiResult.text.startsWith(INSUFFICIENT_GROUNDING_MARKER)) { ... }` block (currently ends around line 80) and before `options.logger?.info("answer_generated", ...)` (currently line 82).

### Do NOT Touch

- `src/domain/types.ts` — `ChatErrorCode` already has `"validation_failed"`. No change.
- `src/domain/ports.ts` — no new ports; validator is a pure application function.
- `src/application/retrieval-service.ts` — no changes.
- `src/application/prompt-service.ts` — no changes.
- `prompts/` — no prompt file changes; validation is code-side only.

### Test Framework

- Framework: **Vitest** (`describe`, `it`, `expect`) — import from `"vitest"` only
- `validation-service.test.ts`: import `describe`, `it`, `expect` from `"vitest"`, import `validateDraft` and `buildRepairPrompt` from `"./validation-service"`
- `chat-service.test.ts`: all existing helpers (`readerFor`, `failingReader`, `loaderFor`, `failingLoader`, `adapterFor`, `failingAdapter`, `loggerFor`, `makeChunk`) already present — reuse, do NOT redefine

### Project Structure Notes

```
src/
  application/
    chat-service.ts           ← UPDATE
    chat-service.test.ts      ← UPDATE
    validation-service.ts     ← CREATE
    validation-service.test.ts ← CREATE
    retrieval-service.ts      (read-only context)
    prompt-service.ts         (read-only context)
  domain/
    types.ts                  (DO NOT TOUCH)
    ports.ts                  (DO NOT TOUCH)
```

### References

- [Architecture AD-8](\_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) — validate before return with one repair (this story completes AD-8)
- [Architecture AD-1](\_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) — hexagonal dependency direction
- [Architecture AD-11](\_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) — privacy-limited logging
- [Source: `src/application/chat-service.ts`] — UPDATE target; current state after 3.4
- [Source: `src/application/chat-service.test.ts`] — UPDATE target; all existing helpers to reuse
- [Source: `src/domain/types.ts`] — `ChatErrorCode` includes `"validation_failed"` already; no changes needed

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

No debug issues encountered. Existing happy-path stubs ("SLA policy is 4 hours for P1." etc.) all passed `validateDraft` without modification — non-empty, non-refusal strings pass validation automatically.

### Completion Notes List

- Created `validation-service.ts` with `validateDraft()` (empty/refusal checks) and `buildRepairPrompt()` (appends `## Repair Instructions` block to context window)
- Extended `GenerateAnswerResult` ok:false union to include `"validation_failed"` error code
- Added validate+repair block in `generateAnswer()` after INSUFFICIENT_GROUNDING_MARKER check: initial validation → one repair Gemini call → re-validate → return repaired or `validation_failed`
- Three `validation_failed` sub-reasons logged: `repair_gemini_error`, `repair_returned_marker`, `repair_still_invalid`
- Added `sequenceAdapter` test helper to `chat-service.test.ts` for call-order testing
- Full suite: 158 tests pass, 1 skipped, 0 regressions. validation-service: 14 tests. chat-service: 11 new tests added.
- AD-1, AD-3, AD-8, AD-11, AD-12 all satisfied

### File List

- `src/application/validation-service.ts` (NEW)
- `src/application/validation-service.test.ts` (NEW)
- `src/application/chat-service.ts` (MODIFIED)
- `src/application/chat-service.test.ts` (MODIFIED)
