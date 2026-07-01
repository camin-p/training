---
baseline_commit: b76304bfa8d51d66bb43737113141b413cccf09e
---

# Story 3.3: Generate Grounded Answers With Gemini Server-Side

## Story

As an internal user,
I want the assistant to generate answers using Gemini and retrieved context,
So that I get concise help based on internal files.

## Status

done

## Acceptance Criteria

**AC1 — Answer generation uses gemini-2.5-flash through shared Gemini foundation**

**Given** relevant chunks, prompt layers, and the shared server-side Gemini adapter foundation are available
**When** answer generation runs
**Then** the answer-generation service calls `gemini-2.5-flash` through the shared `GeminiAdapter`
**And** the browser never receives Gemini credentials or raw provider responses.

**AC2 — Typed error on missing/invalid Gemini configuration**

**Given** Gemini configuration is missing or invalid
**When** answer generation is requested
**Then** the service returns `{ ok: false, code: "gemini_config", message: "..." }`
**And** no credential values are included in the response or logs.

**AC3 — Typed error on Gemini API failure**

**Given** the Gemini API call fails
**When** the failure is handled
**Then** the service returns `{ ok: false, code: "gemini_call", message: "..." }`
**And** operational logs include `retrievedCount` and `promptLayerCount` only — no chunk text, no prompt content.

## Tasks / Subtasks

- [x] **Task 1: Create `src/application/chat-service.ts`**
  - [x] Export `GenerateAnswerOptions` type (reader, loader, gemini, logger?, previousComposed?)
  - [x] Export `GenerateAnswerResult` discriminated union type
  - [x] Implement `generateAnswer(question, options)` as pure async function
  - [x] Call `retrieveRelevantChunks` from retrieval-service
  - [x] Call `loadPromptLayers` from prompt-service
  - [x] Assemble context window: composedPrompt + chunk excerpts + question
  - [x] Call `options.gemini.generate(contextWindow)`
  - [x] Return `{ ok: true, answer, chunks, promptReloaded }` on success
  - [x] Propagate `gemini_config`, `gemini_call`, `prompt_load`, `index_unavailable` errors
  - [x] Log `answer_generated` with `retrievedCount` only (AD-11)
  - [x] Do NOT import `fs`, `path`, `@google/genai`, or any adapter code directly (AD-1)
  - [x] Do NOT wire to any route — that is story 3.6's scope

- [x] **Task 2: Create `src/application/chat-service.test.ts`**
  - [x] Mirror helper pattern from `retrieval-service.test.ts`: `readerFor()`, `loggerFor()`, `loaderFor()`, `adapterFor()`
  - [x] Test: happy path — returns ok:true with answer, chunks, promptReloaded
  - [x] Test: gemini_config error propagates correctly
  - [x] Test: gemini_call error propagates correctly
  - [x] Test: prompt_load error propagates correctly
  - [x] Test: index_unavailable error propagates correctly
  - [x] Test: log event `answer_generated` with only retrievedCount and no sensitive data
  - [x] Test: no credential leakage (apiKey never in log metadata)
  - [x] All existing 116 tests must still pass (zero regressions)

### Review Findings

- [x] [Review][Patch] No log on Gemini failure path — AC3 requires operational logs when Gemini call fails [src/application/chat-service.ts:50]
- [x] [Review][Defer] Prompt injection via chunk text in context window [src/application/chat-service.ts:20] — deferred, pre-existing; internal files only, prototype scope
- [x] [Review][Defer] Empty Gemini response treated as success [src/application/chat-service.ts:48] — deferred, pre-existing; story 3.5 validates
- [x] [Review][Defer] `promptLayerCount` missing from success log [src/application/chat-service.ts:52] — deferred; explicitly deferred in dev notes; LoadPromptsResult doesn't expose layerCount
- [x] [Review][Defer] `geminiResult` error forwarded without credential sanitization — deferred; adapter responsibility; current gemini-adapter.ts is safe

## Dev Notes

### Architecture Constraints (MUST NOT violate)

- **AD-1 hexagonal direction**: `chat-service.ts` is an application service — MUST NOT import `fs`, `path`, `@google/genai`, or any adapter module directly. Depends only on `@/src/domain/ports` and `@/src/domain/types`.
- **AD-3 server-only Gemini access**: All Gemini calls happen in application/adapter layers server-side. Credentials never reach the browser.
- **AD-11 privacy-limited logs**: Log only `retrievedCount` and `promptLayerCount`. Never log chunk text, prompt content, API keys, or model output.
- **AD-12 local Node runtime first**: No new npm packages. `chat-service.ts` has zero runtime dependencies beyond calling its port interfaces.

### `GenerateAnswerResult` and `GenerateAnswerOptions` shapes

```typescript
// src/application/chat-service.ts

import type { GeminiAdapter, KnowledgeIndexReader, OperationalLogger, PromptLoader } from "@/src/domain/ports";
import type { ChatErrorCode, SourceChunk } from "@/src/domain/types";
import { retrieveRelevantChunks } from "./retrieval-service";
import { loadPromptLayers } from "./prompt-service";

export type GenerateAnswerOptions = {
  reader: KnowledgeIndexReader;
  loader: PromptLoader;
  gemini: GeminiAdapter;
  logger?: OperationalLogger;
  previousComposed?: string;  // caller owns cache (same as prompt-service pattern)
  topK?: number;
};

export type GenerateAnswerResult =
  | { ok: true; answer: string; chunks: SourceChunk[]; promptReloaded: boolean }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call" | "prompt_load" | "index_unavailable">; message: string };

export async function generateAnswer(question: string, options: GenerateAnswerOptions): Promise<GenerateAnswerResult> {
  // 1. Retrieve chunks
  const retrieveResult = await retrieveRelevantChunks(question, {
    reader: options.reader,
    logger: options.logger,
    topK: options.topK
  });
  if (!retrieveResult.ok) {
    return retrieveResult;
  }

  // 2. Load prompt layers
  const promptResult = await loadPromptLayers({
    loader: options.loader,
    logger: options.logger,
    previousComposed: options.previousComposed
  });
  if (!promptResult.ok) {
    return promptResult;
  }

  // 3. Assemble context window
  const contextWindow = assembleContextWindow(question, retrieveResult.chunks, promptResult.composedPrompt);

  // 4. Call Gemini
  const geminiResult = await options.gemini.generate(contextWindow);
  if (!geminiResult.ok) {
    return geminiResult;
  }

  // 5. Log (privacy-limited)
  options.logger?.info("answer_generated", {
    retrievedCount: retrieveResult.chunks.length,
    promptLayerCount: /* from promptResult */ 0  // note: PromptLoadResult.layerCount not exposed by LoadPromptsResult — see note below
  });

  return {
    ok: true,
    answer: geminiResult.text,
    chunks: retrieveResult.chunks,
    promptReloaded: promptResult.reloaded
  };
}
```

> **IMPORTANT NOTE on `promptLayerCount` in logs**: `LoadPromptsResult` (from `prompt-service.ts`) does NOT expose `layerCount` — it only returns `composedPrompt` and `reloaded`. Two options:
> 1. Log `retrievedCount` only (simpler, no type changes)
> 2. Extend `LoadPromptsResult` to include `layerCount`
>
> **Decision: Log `retrievedCount` only for this story.** `layerCount` logging can be deferred. Do not extend `LoadPromptsResult` unless the story explicitly requires it. Avoid scope creep.

### Context Window Assembly Format

```typescript
function assembleContextWindow(question: string, chunks: SourceChunk[], composedPrompt: string): string {
  const chunkSection = chunks.length > 0
    ? chunks.map((c) => `[${c.fullPath}]\n${c.textExcerpt}`).join("\n\n---\n\n")
    : "(no relevant source chunks found)";

  return `${composedPrompt}\n\n## Source Context\n\n${chunkSection}\n\n## Question\n\n${question}`;
}
```

This format is internal-only (server-side). The assembled string never reaches the browser.

### Caller Owns the Cache (same as story 3.2)

`previousComposed` enables the `promptReloaded` diagnostic. The caller (future route handler in story 3.6) is responsible for caching the previous value across requests. `chat-service.ts` is stateless — no module-level state.

### Test Helper Pattern (mirror retrieval-service.test.ts exactly)

```typescript
// src/application/chat-service.test.ts

import { describe, expect, it } from "vitest";
import { generateAnswer } from "./chat-service";
import type { GeminiAdapter, GeminiGenerateResult, KnowledgeIndexReader, KnowledgeIndex, OperationalLogger, PromptLoadResult, PromptLoader } from "@/src/domain/ports";
import type { SourceChunk } from "@/src/domain/types";
import path from "path";

const root = { id: "default", fullPath: "/knowledge-folders/default" };

function readerFor(chunks: SourceChunk[]): KnowledgeIndexReader {
  const index: KnowledgeIndex = {
    generatedAt: "2026-07-01T00:00:00.000Z",
    root,
    chunks,
    skippedSources: [],
    scannedCount: chunks.length,
    indexedSourceCount: chunks.length
  };
  return { read: async () => index };
}

function loaderFor(content: string, layerCount = 1): PromptLoader {
  return { load: async (): Promise<PromptLoadResult> => ({ composedPrompt: content, layerCount }) };
}

function adapterFor(text: string): GeminiAdapter {
  return { generate: async (): Promise<GeminiGenerateResult> => ({ ok: true, text }) };
}

function failingAdapter(code: "gemini_config" | "gemini_call", message: string): GeminiAdapter {
  return { generate: async (): Promise<GeminiGenerateResult> => ({ ok: false, code, message }) };
}

function loggerFor(logs: unknown[]): OperationalLogger {
  return {
    warn: (event, metadata) => { logs.push({ event, metadata }); },
    info: (event, metadata) => { logs.push({ event, metadata }); }
  };
}

function makeChunk(id: string, textExcerpt: string): SourceChunk {
  return {
    chunkId: `chunk-${id}`,
    sourceId: `source-${id}`,
    fullPath: path.join(root.fullPath, `${id}.md`),
    fileType: "markdown",
    textExcerpt,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z"
  };
}
```

### Files to Modify (UPDATE — read before touching)

None for this story. `retrieval-service.ts` and `prompt-service.ts` are called, not modified.

### Files to Create (NEW)

| File | Purpose |
|------|---------|
| `src/application/chat-service.ts` | `generateAnswer()` orchestrator: retrieval → prompt → Gemini |
| `src/application/chat-service.test.ts` | Unit tests, helper stubs only |

### Do NOT Touch

| File | Reason |
|------|--------|
| `app/api/agent/chat/route.ts` | Wired in story 3.6, not this story |
| `src/domain/types.ts` | All needed error codes already exist |
| `src/domain/ports.ts` | `GeminiAdapter`, `PromptLoader`, `KnowledgeIndexReader` ports already defined |
| `src/application/retrieval-service.ts` | Import only, do not modify |
| `src/application/prompt-service.ts` | Import only, do not modify |

### Test Framework

- Vitest (`describe`, `it`, `expect`) — no Mocha/Jest
- Use real stub objects (no `vi.fn()` spies) — mirror `retrieval-service.test.ts` pattern exactly
- No filesystem hits in `chat-service.test.ts`

### Previous Story Intelligence (from 3.1 and 3.2)

- Retrieval service (3.1) and prompt service (3.2) are standalone — NOT wired into routes. Same rule applies here: `chat-service.ts` is NOT wired to any route.
- Factory pattern: `createGeminiAdapter(config)` already exists — use it when called from adapters. In tests, stub `GeminiAdapter` directly.
- Discriminated union result pattern: `{ ok: true; ... } | { ok: false; code: "..."; message: string }` — exact same shape as `RetrieveResult` and `LoadPromptsResult`.
- `gemini_config` and `gemini_call` error codes already exist in `ChatErrorCode` in `src/domain/types.ts`. Do NOT add them again.
- `promptReloaded` field already exists in `AgentResponse.diagnostics` in `src/domain/types.ts` — use when building the final response in story 3.6.
- Per-request strategy: no module-level state. Caller (route handler in story 3.6) passes `previousComposed`.
- The `prompt-service.ts` `LoadPromptsResult` does NOT include `layerCount` — that is internal to `PromptLoader.load()`. Log only what you have.
- 116/116 tests pass currently — run `npm test` after implementation; zero regressions allowed.

### Project Structure Notes

```
src/
  application/
    chat-service.ts         ← NEW (this story)
    chat-service.test.ts    ← NEW (this story)
    retrieval-service.ts    ← import only
    prompt-service.ts       ← import only
    indexing-service.ts
  domain/
    ports.ts                ← read to understand GeminiAdapter, PromptLoader, KnowledgeIndexReader
    types.ts                ← read to understand ChatErrorCode, SourceChunk
  adapters/
    gemini/
      gemini-adapter.ts     ← do not import from chat-service.ts (AD-1)
      gemini-config.ts      ← do not import from chat-service.ts (AD-1)
```

### References

- [Architecture AD-1: Hexagonal dependency direction](_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1)
- [Architecture AD-3: Server-only Gemini access](_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-3)
- [Architecture AD-11: Privacy-limited logging](_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-11)
- [Source: `src/domain/ports.ts`] — `GeminiAdapter`, `PromptLoader`, `KnowledgeIndexReader`, `OperationalLogger`
- [Source: `src/domain/types.ts`] — `ChatErrorCode`, `SourceChunk`, `AgentResponse`
- [Source: `src/application/retrieval-service.ts`] — discriminated union + logger pattern to mirror
- [Source: `src/application/prompt-service.ts`] — previousComposed pattern to mirror
- [Source: `src/adapters/gemini/gemini-adapter.ts`] — existing `GeminiAdapter` implementation

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

- Test fix: initial `retrievedCount` mismatch — question "What is SLA?" had punctuation "sla?" not matching chunk "SLA text". Fixed test to use question "SLA incident" and chunks containing those exact words.

### Completion Notes List

- `generateAnswer()` is pure/stateless — no module-level cache. Caller (story 3.6) owns `previousComposed`.
- Orchestrates retrieval → prompt loading → Gemini call in strict order; propagates discriminated union errors from each stage.
- Context window format: composedPrompt → source chunks (file path + text, separated by `---`) → question.
- AD-11 respected: logs only `retrievedCount`, never chunk text, prompt content, or credentials.
- AD-1 respected: zero imports from `fs`, `path`, `@google/genai`, or any adapter module.
- Route not touched — that is story 3.6 scope.
- 9 new tests in chat-service.test.ts; 125/125 total pass, zero regressions.

### File List

- `src/application/chat-service.ts` (NEW)
- `src/application/chat-service.test.ts` (NEW)
