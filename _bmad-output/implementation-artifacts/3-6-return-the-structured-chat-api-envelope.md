---
baseline_commit: 9389b5c
---

# Story 3.6: Return The Structured Chat API Envelope

## Story

**As a** frontend developer,
**I want** every chat response to use a consistent structured envelope,
**so that** the UI can render grounded answers, unsupported answers, errors, diagnostics, and references without guessing.

## Status

done

## Acceptance Criteria

**Given** a chat request succeeds with a grounded answer
**When** the API returns
**Then** the response follows `{ ok, answer, references, unsupported, error, diagnostics }`
**And** `ok` is true with `answer` and `references` populated as appropriate.

**Given** a chat request results in unsupported handling
**When** the API returns
**Then** the response follows the same envelope
**And** `unsupported` is populated with a reason and user-visible message.

**Given** a chat request fails due to configuration, prompt, index, Gemini, or validation failure
**When** the API returns
**Then** the response follows the same envelope
**And** `error.code` uses a known typed error code.

## Tasks / Subtasks

- [x] **Task 1**: Add pure envelope mapping from `GenerateAnswerResult` to `AgentResponse` (AC: 1, 2, 3)
  - [x] Create `src/application/chat-envelope.ts`
  - [x] Export `referencesFromChunks(chunks: SourceChunk[]): Reference[]`
  - [x] Deduplicate references by `fullPath` plus locator metadata (`workbookSheet`, `page`, `section`)
  - [x] Export `toAgentResponse(result: GenerateAnswerResult): AgentResponse`
  - [x] Grounded result maps to `{ ok: true, answer, references, diagnostics }`
  - [x] Unsupported result maps to `{ ok: true, references, unsupported, diagnostics }`
  - [x] Error result maps to `{ ok: false, references: [], error }`

- [x] **Task 2**: Cover envelope behavior with focused unit tests (AC: 1, 2, 3)
  - [x] Create `src/application/chat-envelope.test.ts`
  - [x] Test grounded answer includes answer text, deduplicated references, and diagnostics
  - [x] Test unsupported `no_relevant_source` returns the unsupported object and an empty references array
  - [x] Test unsupported `insufficient_grounding` preserves deduplicated retrieved references
  - [x] Test typed error result returns `ok: false`, `references: []`, and the original typed `error.code`

- [x] **Task 3**: Wire `/api/agent/chat` to the grounded answer pipeline (AC: 1, 2, 3)
  - [x] Import and use `generateAnswer()` from `src/application/chat-service.ts`
  - [x] Import and use `toAgentResponse()` from `src/application/chat-envelope.ts`
  - [x] Build server-side dependencies in the route only: JSON index reader, prompt file adapter, Gemini config, Gemini adapter, and privacy-limited logger
  - [x] If `resolveGeminiConfig()` fails, return the same structured envelope with `error.code = "gemini_config"` and HTTP 500
  - [x] For `generateAnswer()` error results, return a structured envelope with HTTP 500
  - [x] For successful grounded or unsupported results, return HTTP 200
  - [x] Keep invalid JSON/request shape responses as typed `invalid_request` envelopes with HTTP 400

- [x] **Task 4**: Update route tests for real envelope branches without real filesystem/Gemini calls (AC: 1, 2, 3)
  - [x] Mock `generateAnswer()` for grounded, unsupported, and typed error branches
  - [x] Mock Gemini config/adapter and server adapters so route tests never require `GEMINI_API_KEY` or `.cache/knowledge-index/index.json`
  - [x] Keep existing invalid request and no saved conversation record assertions
  - [x] Add route tests for grounded answer references, unsupported envelope, `gemini_config` setup error, and downstream typed failure

### Review Findings

- [x] [Review][Patch] Route logger forwarded question/source metadata from application logs, violating privacy-limited logging [app/api/agent/chat/route.ts] - sanitized route log metadata before console output and added regression coverage.

## Dev Notes

### Architecture Constraints

- `app/api/agent/chat/route.ts` is a Next.js route handler adapter. It may import server-side adapters and application services.
- `src/application/chat-envelope.ts` must stay pure application/domain code. It must not import `fs`, `path`, `next/server`, `@google/genai`, or UI components.
- Browser responses must use the stable `AgentResponse` envelope: `{ ok, answer, references, unsupported, error, diagnostics }`.
- Never return raw Gemini provider responses or internal `chunks` to the browser.
- Gemini credentials remain server-only. Only route/server adapter code may resolve config or create the Gemini adapter.
- Logs must stay privacy-limited: status codes, result class, counts, and typed error codes are acceptable; do not log question text, source excerpts, answer text, prompt text, or credentials.
- No new npm dependencies are required.

### Current Code State

- `src/domain/types.ts` already defines `Reference`, `AgentResponse`, `ChatErrorCode`, `SourceChunk`, and includes `"validation_failed"`.
- `src/application/chat-service.ts` already returns `GenerateAnswerResult`:
  - grounded: `{ ok: true, answer, chunks, promptReloaded }`
  - unsupported: `{ ok: true, unsupported, chunks }`
  - error: `{ ok: false, code, message }`
- `app/api/agent/chat/route.ts` currently validates request shape but returns a stub success envelope with `retrievedCount: 0`.
- Existing adapters to reuse:
  - `createJsonIndexReader()` from `src/adapters/index/json-index-reader.ts`
  - `createPromptFileAdapter()` from `src/adapters/prompts/prompt-file-adapter.ts`
  - `resolveGeminiConfig()` from `src/adapters/gemini/gemini-config.ts`
  - `createGeminiAdapter()` from `src/adapters/gemini/gemini-adapter.ts`

### Reference Mapping Rules

Map each returned `SourceChunk` to a `Reference`:

```typescript
{
  fullPath: chunk.fullPath,
  fileType: chunk.fileType,
  workbookSheet: chunk.workbookSheet,
  page: chunk.page,
  section: chunk.section
}
```

Omit optional keys when they are `undefined`. Deduplicate by a stable key composed from `fullPath`, `workbookSheet`, `page`, and `section`.

### HTTP Status Guidance

- `400`: invalid JSON or invalid `ChatRequest`
- `500`: setup failure (`gemini_config`) or downstream typed pipeline failure (`gemini_call`, `prompt_load`, `index_unavailable`, `validation_failed`)
- `200`: grounded answer and unsupported answer envelopes

### Testing Notes

- Framework: Vitest.
- Prefer pure unit tests for `chat-envelope.ts`.
- Route tests can use `vi.mock` for imported modules. Vitest hoists `vi.mock`; keep mutable mock functions declared through `vi.hoisted` if the test needs to reconfigure return values.
- Next.js route handlers support Web `Request`/`Response` APIs and `NextResponse.json`; keep tests at the route boundary.

### Previous Story Intelligence

- Story 3.5 established validation and one repair inside `generateAnswer()`; this story should not alter that validation behavior.
- Existing `GenerateAnswerResult` error codes already cover `validation_failed`, `gemini_config`, `gemini_call`, `prompt_load`, and `index_unavailable`.
- Preserve the current retrieval and prompt-loading behavior; this story only exposes their outcomes through the API envelope.

### Files to Create

| File | Purpose |
| --- | --- |
| `src/application/chat-envelope.ts` | Pure envelope/reference mapper |
| `src/application/chat-envelope.test.ts` | Unit tests for grounded, unsupported, and typed error envelope mapping |

### Files to Modify

| File | Change |
| --- | --- |
| `app/api/agent/chat/route.ts` | Replace stub success with real pipeline wiring and envelope mapping |
| `app/api/agent/chat/route.test.ts` | Mock server dependencies and cover all envelope branches |
| `_bmad-output/implementation-artifacts/sprint-status.yaml` | Story status updates through workflow |
| `_bmad-output/implementation-artifacts/3-6-return-the-structured-chat-api-envelope.md` | Dev record, tasks, file list, status |

### Do Not Touch

- `src/application/chat-service.ts` validation and repair logic.
- `src/application/retrieval-service.ts` scoring behavior.
- `src/application/prompt-service.ts` deterministic prompt composition.
- UI reference card rendering. Epic 4 owns richer reference UX.

### References

- [Architecture Spine AD-1](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - hexagonal dependency direction
- [Architecture Spine AD-3](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - server-only Gemini access
- [Architecture Spine AD-9](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - structured reference objects and API envelope
- [Architecture Spine AD-11](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md) - privacy-limited logging
- [Solution Design: Core Types](../planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md) - expected response envelope shape
- [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) - route handlers use Web Request/Response APIs
- [Vitest Mocking Guide](https://vitest.dev/guide/mocking) - `vi.mock` is hoisted before imports

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- Focused tests: `npm test -- app/api/agent/chat/route.test.ts src/application/chat-envelope.test.ts` - 13 passed.
- TypeScript: `npx tsc --noEmit` - passed.
- Full regression: `npm test` - 169 passed, 1 skipped.
- Lint: `npm run lint` - passed.

### Completion Notes List

- Created `chat-envelope.ts` to map `GenerateAnswerResult` into the browser-facing `AgentResponse` envelope.
- Added reference extraction and deduplication by full path plus locator metadata.
- Wired `/api/agent/chat` to resolve server-only Gemini config, instantiate server adapters, call `generateAnswer()`, and return typed structured envelopes.
- Preserved invalid request handling as `invalid_request` with HTTP 400; setup and downstream typed failures return HTTP 500 envelopes.
- Updated route tests with mocked server dependencies and added pure mapper tests for grounded, unsupported, and error branches.
- Fixed TypeScript-only test issues in `chat-service.test.ts` so the full `tsc --noEmit` validation passes.
- Code review found and fixed route logging privacy leakage by redacting question, answer, prompt, and source-excerpt metadata before console logging.

### File List

- `src/application/chat-envelope.ts` (NEW)
- `src/application/chat-envelope.test.ts` (NEW)
- `app/api/agent/chat/route.ts` (MODIFIED)
- `app/api/agent/chat/route.test.ts` (MODIFIED)
- `src/application/chat-service.test.ts` (MODIFIED)
- `_bmad-output/implementation-artifacts/3-6-return-the-structured-chat-api-envelope.md` (NEW/MODIFIED)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (MODIFIED)
