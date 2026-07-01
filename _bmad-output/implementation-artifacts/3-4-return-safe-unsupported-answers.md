---
baseline_commit: 85530566d6935e4acbdff4d52911b812925019fe
---

# Story 3.4: Return Safe Unsupported Answers

## Story

**As an** internal user,
**I want** the assistant to say when available files do not support an answer,
**So that** I do not act on fabricated information.

## Status

done

## Acceptance Criteria

**Given** retrieval finds no relevant source chunks
**When** the answer pipeline completes
**Then** the response includes `unsupported.reason` as `no_relevant_source`
**And** the answer clearly states that no relevant source was found in the configured folder
**And** Gemini is NOT called (skip for performance and to prevent hallucination).

**Given** retrieval finds chunks but Gemini signals it cannot answer from context
**When** Gemini's response begins with the marker `INSUFFICIENT_GROUNDING:`
**Then** the response includes `unsupported.reason` as `insufficient_grounding`
**And** the user-visible message is taken from the text after the marker
**And** the response avoids unsupported factual claims.

**Given** an unsupported answer result is produced
**When** the logger is present
**Then** `"unsupported_answer"` is logged with `reason` and `retrievedCount`
**And** no question text, chunk content, or model output is logged.

## Tasks / Subtasks

- [x] **Task 1**: Extend `GenerateAnswerResult` type in `chat-service.ts`
  - [x] Export constant `INSUFFICIENT_GROUNDING_MARKER = "INSUFFICIENT_GROUNDING:"` from `chat-service.ts`
  - [x] Add new union member: `{ ok: true; unsupported: { reason: "no_relevant_source" | "insufficient_grounding"; message: string }; chunks: SourceChunk[] }`
  - [x] Keep existing `{ ok: true; answer: string; chunks: SourceChunk[]; promptReloaded: boolean }` member unchanged
  - [x] Keep existing `{ ok: false; ... }` member unchanged

- [x] **Task 2**: Implement `no_relevant_source` detection in `generateAnswer()`
  - [x] After `retrieveResult` returns `ok: true`, immediately check `retrieveResult.chunks.length === 0`
  - [x] If empty: log `"unsupported_answer"` with `{ reason: "no_relevant_source", retrievedCount: 0 }`
  - [x] Return `{ ok: true, unsupported: { reason: "no_relevant_source", message: NO_RELEVANT_SOURCE_MESSAGE }, chunks: [] }`
  - [x] Do NOT proceed to prompt loading or Gemini call

- [x] **Task 3**: Implement `insufficient_grounding` detection in `generateAnswer()`
  - [x] After `geminiResult.ok === true`, check `geminiResult.text.startsWith(INSUFFICIENT_GROUNDING_MARKER)`
  - [x] If marker found: extract user message = `geminiResult.text.slice(INSUFFICIENT_GROUNDING_MARKER.length).trim()`
  - [x] Fall back to default `INSUFFICIENT_GROUNDING_MESSAGE` if extracted message is empty
  - [x] Log `"unsupported_answer"` with `{ reason: "insufficient_grounding", retrievedCount: chunks.length }`
  - [x] Return `{ ok: true, unsupported: { reason: "insufficient_grounding", message }, chunks: retrieveResult.chunks }`

- [x] **Task 4**: Create guard-rail prompt file for Gemini marker instructions
  - [x] Create `prompts/guard-rail/01-insufficient-grounding.md` with instructions for Gemini to use the marker

- [x] **Task 5**: Update `chat-service.test.ts`
  - [x] Replace existing "returns ok: true with empty chunks when no relevant source found" test — it must now expect `unsupported.reason === "no_relevant_source"` and must NOT expect Gemini to be called
  - [x] Add test: `no_relevant_source` when retrieval returns empty chunks
  - [x] Add test: `insufficient_grounding` when Gemini text starts with `INSUFFICIENT_GROUNDING:`
  - [x] Add test: `insufficient_grounding` uses text after marker as the message
  - [x] Add test: falls back to default message when text after marker is empty
  - [x] Add test: logs `"unsupported_answer"` with correct fields for each unsupported case
  - [x] Add test: `no_relevant_source` does NOT call Gemini (use a `failingAdapter` as the gemini stub — if it were called it would fail the test)
  - [x] Verify all existing passing tests still pass (no regressions on happy path and error paths)

### Review Findings

- [x] [Review][Patch] Ambiguous discriminated union — both `ok: true` branches indistinguishable without structural check; add `unsupported?: never` to answer branch and `answer?: never` to unsupported branch [`src/application/chat-service.ts:25`]
- [x] [Review][Patch] Log hardcodes `retrievedCount: 0` — use `retrieveResult.chunks.length` for refactor-safety [`src/application/chat-service.ts:47`]
- [x] [Review][Patch] Missing test: marker present but NOT at start should pass through as normal answer (guards against future `includes()` refactor) [`src/application/chat-service.test.ts`]
- [x] [Review][Patch] Missing test: `loadPromptLayers` is also skipped when chunks empty — use `failingLoader` to prove [`src/application/chat-service.test.ts`]
- [x] [Review][Defer] Untrusted LLM output in `message` field — sanitization/length cap belongs at API/UI layer (story 3.6), not service layer [`src/application/chat-service.ts:72`] — deferred, pre-existing
- [x] [Review][Defer] Empty string Gemini response unhandled — pre-existing pattern; Gemini SDK returns `ok: false` for blocked responses [`src/application/chat-service.ts:72`] — deferred, pre-existing

## Dev Notes

### Architecture Constraints (MUST NOT violate)

- **AD-1 hexagonal direction**: `chat-service.ts` is an application service — MUST NOT import `fs`, `path`, `@google/genai`, or any adapter. Only depends on `@/src/domain/ports` and `@/src/domain/types`.
- **AD-3 server-only Gemini**: All Gemini calls remain server-side only. This story adds early returns that skip Gemini — no client-side implications.
- **AD-11 privacy-limited logs**: Log `"unsupported_answer"` with `reason` and `retrievedCount` only. Never log question text, chunk content, or Gemini output.
- **AD-12 no new packages**: Zero new npm dependencies. Pure TypeScript logic using existing port interfaces.

### Extended `GenerateAnswerResult` Shape (story 3.4 target)

```typescript
// Export from chat-service.ts
export const INSUFFICIENT_GROUNDING_MARKER = "INSUFFICIENT_GROUNDING:";

const NO_RELEVANT_SOURCE_MESSAGE =
  "No relevant information was found in the knowledge folder. Try rephrasing your question or adding the relevant source file.";

const INSUFFICIENT_GROUNDING_MESSAGE =
  "The available sources do not contain enough information to answer this question confidently.";

export type GenerateAnswerResult =
  | { ok: true; answer: string; chunks: SourceChunk[]; promptReloaded: boolean }
  | { ok: true; unsupported: { reason: "no_relevant_source" | "insufficient_grounding"; message: string }; chunks: SourceChunk[] }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call" | "prompt_load" | "index_unavailable">; message: string };
```

### Updated `generateAnswer()` Flow

```
1. retrieveRelevantChunks()
   → ok: false  → return error (unchanged)
   → ok: true, chunks: []  → log unsupported, return { ok: true, unsupported: { reason: "no_relevant_source" } }  ← NEW
   → ok: true, chunks: [...]  → continue

2. loadPromptLayers()
   → ok: false  → return error (unchanged)
   → ok: true  → continue

3. assembleContextWindow()  → (unchanged)

4. gemini.generate()
   → ok: false  → log answer_generation_failed, return error (unchanged)
   → ok: true, text.startsWith(INSUFFICIENT_GROUNDING_MARKER)  → log unsupported, return { ok: true, unsupported: { reason: "insufficient_grounding" } }  ← NEW
   → ok: true  → continue

5. log answer_generated, return { ok: true, answer, chunks, promptReloaded }  (unchanged)
```

### Guard-Rail Prompt File to Create

Create `prompts/guard-rail/01-insufficient-grounding.md` with content that instructs Gemini:

> When the provided source context does not contain enough information to answer the question confidently from the given materials, respond with exactly:
> `INSUFFICIENT_GROUNDING: ` followed by a single sentence explaining why you cannot answer (e.g., "The provided documents do not contain information about this topic."). Do not attempt to answer from general knowledge outside the provided sources.

The `prompts/guard-rail/` folder is already loaded by `prompt-service.ts` → `loadPromptLayers()` in alphabetical order per AD-7. No changes to `prompt-service.ts` required — it already scans the folder.

### Files to Modify (UPDATE — read before touching)

| File | Change |
|------|--------|
| `src/application/chat-service.ts` | Add `INSUFFICIENT_GROUNDING_MARKER` export, extend `GenerateAnswerResult`, add two unsupported detection branches in `generateAnswer()` |
| `src/application/chat-service.test.ts` | Replace the "empty chunks" test, add unsupported-path tests, verify all existing tests still pass |

**Read `chat-service.ts` before touching it.** The existing `generateAnswer()` flow is:
1. `retrieveRelevantChunks()` — if fail return
2. `loadPromptLayers()` — if fail return
3. `assembleContextWindow()`
4. `gemini.generate()` — if fail return + log
5. log `answer_generated`
6. return success

Insert the `chunks.length === 0` check **between steps 1 and 2**. Insert the `startsWith(marker)` check **between steps 4 and 5**.

**Read `chat-service.test.ts` before touching it.** The test
```
it("returns ok: true with empty chunks when no relevant source found", ...)
```
currently passes and **must be replaced** — it is the primary regression target for this story. Its current expectation `{ ok: true, answer: "I cannot answer this." }` will be wrong after this change.

### Files to Create (NEW)

| File | Purpose |
|------|---------|
| `prompts/guard-rail/01-insufficient-grounding.md` | Gemini instruction for insufficient-grounding marker |

### Do NOT Touch

- `src/domain/types.ts` — `AgentResponse.unsupported` already has the right shape; `ChatErrorCode` needs no new codes for unsupported paths. No change.
- `src/domain/ports.ts` — no port changes needed; `GeminiAdapter.generate()` return type is unchanged.
- `src/application/retrieval-service.ts` — no changes; it already returns `{ ok: true, chunks: [] }` when nothing matches.
- `src/application/prompt-service.ts` — no changes; prompt loading skips entirely when chunks are empty.
- `prompts/validation/`, `prompts/workflow-instruction/`, `prompts/output-restriction/` — only `guard-rail` folder gets a new file.

### Test Framework

- Framework: **Vitest** (`describe`, `it`, `expect`) — import from `"vitest"` only
- No `jest`, no `@testing-library` — pure unit tests with local stubs
- All test helpers (`readerFor`, `failingReader`, `loaderFor`, `failingLoader`, `adapterFor`, `failingAdapter`, `loggerFor`, `makeChunk`) already exist in `chat-service.test.ts` — reuse them, do NOT redefine

**Key test pattern for proving Gemini is NOT called on `no_relevant_source`:**
```typescript
it("does not call Gemini when chunks are empty (no_relevant_source)", async () => {
  const result = await generateAnswer("unrelated question xyz", {
    reader: readerFor([makeChunk("a", "Ford incident")]),
    loader: loaderFor("system prompt"),
    gemini: failingAdapter("gemini_call", "should not be called")  // will throw if called
  });
  expect(result).toMatchObject({ ok: true, unsupported: { reason: "no_relevant_source" } });
});
```

**Test pattern for `insufficient_grounding` from Gemini marker:**
```typescript
it("returns insufficient_grounding when Gemini text starts with marker", async () => {
  const chunks = [makeChunk("a", "Ford incident details")];
  const result = await generateAnswer("What is the SLA?", {
    reader: readerFor(chunks),
    loader: loaderFor("system prompt"),
    gemini: adapterFor("INSUFFICIENT_GROUNDING: The documents do not mention SLA details.")
  });
  expect(result).toMatchObject({
    ok: true,
    unsupported: {
      reason: "insufficient_grounding",
      message: "The documents do not mention SLA details."
    }
  });
});
```

### Previous Story Intelligence (from 3.3)

- **`GenerateAnswerResult` is in `chat-service.ts` only** — not in `types.ts`. Do not create a duplicate type elsewhere.
- **Discriminated union pattern**: All result types use `ok: boolean` discriminator. The new unsupported branch uses `ok: true` with `unsupported` field (successful operation, just unsupported content).
- **Logger calls use `warn()` or `info()`** — unsupported answers should use `warn()` per AD-11 conventions (it is not a system error but a notable condition).
- **`assembleContextWindow()` is unchanged** — its `(no relevant source chunks found)` placeholder is only reached when chunks are empty AND we call Gemini. After story 3.4, the code path that was using that placeholder no longer exists (we early-return before calling Gemini). Leave the function body as-is, it will still serve future cases if the logic ever changes.
- **`topK` and `previousComposed` are optional** — no new options needed for unsupported handling; the existing `GenerateAnswerOptions` type is unchanged.
- **Story 3.5 will add `validation_failed`** to the unsupported reasons — do NOT add it in story 3.4. Keep the type scoped to `"no_relevant_source" | "insufficient_grounding"`.

### Project Structure Notes

```
src/
  application/
    chat-service.ts          ← UPDATE
    chat-service.test.ts     ← UPDATE
    retrieval-service.ts     (read-only context)
    prompt-service.ts        (read-only context)
  domain/
    types.ts                 (DO NOT TOUCH)
    ports.ts                 (DO NOT TOUCH)
prompts/
  guard-rail/
    01-insufficient-grounding.md  ← CREATE
```

### References

- [Architecture AD-1](_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1) — hexagonal dependency direction
- [Architecture AD-3](_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-3) — server-only Gemini
- [Architecture AD-7](_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-7) — deterministic prompt layer order (why guard-rail file gets `01-` prefix)
- [Architecture AD-11](_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-11) — privacy-limited logging
- [Source: `src/application/chat-service.ts`] — UPDATE target; read current state before modifying
- [Source: `src/application/chat-service.test.ts`] — UPDATE target; replace the empty-chunks test
- [Source: `src/application/retrieval-service.ts`] — returns `{ ok: true, chunks: [] }` for no-match; story 3.4 detects this in chat-service, not retrieval-service
- [Source: `src/domain/types.ts`] — `AgentResponse.unsupported` shape already defined; read for consistency

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

- Old test "returns ok: true with empty chunks when no relevant source found" replaced — behavior intentionally changed by story 3.4
- Chunk text/question word mismatch discovered: trailing `?` on question creates `"sla?"` token that doesn't match chunk text; fixed by using questions without trailing punctuation in tests for insufficient_grounding cases
- Old error-propagation tests used `makeChunk("a", "text")` + question `"question"` — no word overlap causes retrieval to return empty chunks, which now hits `no_relevant_source` path; fixed by using `makeChunk("a", "question related content")`

### Completion Notes List

- Added `INSUFFICIENT_GROUNDING_MARKER = "INSUFFICIENT_GROUNDING:"` export to `chat-service.ts`
- Extended `GenerateAnswerResult` with new `{ ok: true; unsupported: {...}; chunks: SourceChunk[] }` union member
- `no_relevant_source`: detects empty chunks after retrieval, skips prompt load and Gemini call entirely, logs `unsupported_answer` via `warn()`
- `insufficient_grounding`: detects `INSUFFICIENT_GROUNDING:` prefix in Gemini response, extracts user message from text after marker (falls back to default), logs `unsupported_answer` with `retrievedCount`
- Created `prompts/guard-rail/01-insufficient-grounding.md` — Gemini instruction to use the marker when unable to answer from context
- All 17 `chat-service.test.ts` tests pass; full suite 133 pass, 0 regressions
- AD-1, AD-3, AD-11, AD-12 all satisfied: no adapter imports, no new packages, no sensitive data logged

### File List

- `src/application/chat-service.ts` (MODIFIED)
- `src/application/chat-service.test.ts` (MODIFIED)
- `prompts/guard-rail/01-insufficient-grounding.md` (NEW)
