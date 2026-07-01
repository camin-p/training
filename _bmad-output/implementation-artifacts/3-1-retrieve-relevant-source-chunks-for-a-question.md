---
baseline_commit: f4f657713a20b52beb0565d4c35de433faf576f5
---

# Story 3.1: Retrieve Relevant Source Chunks For A Question

Status: done

## Story

As an internal user,
I want my question to be matched against indexed source content,
so that answers can be grounded in the configured knowledge folder.

## Acceptance Criteria

**AC1 — Happy path retrieval:**
**Given** the index contains source chunks
**When** the user submits a question
**Then** the backend retrieves relevant chunks before answer generation
**And** retrieved chunks include reference metadata (`fullPath`, `fileType`, plus optional `workbookSheet`, `page`, `section`)

**AC2 — Index unavailable:**
**Given** the index file is missing or unreadable
**When** retrieval is requested
**Then** the backend returns a typed `index_unavailable` error result
**And** no Gemini answer generation is attempted

**AC3 — No relevant chunks:**
**Given** the index contains chunks but none match the question
**When** retrieval completes
**Then** the service returns an ok result with an empty `chunks` array
**And** the pipeline moves to unsupported-answer handling (story 3.4)
**And** no Gemini call is made to invent an answer from general knowledge

## Tasks / Subtasks

- [x] **Task 1: Add `KnowledgeIndexReader` port** (`src/domain/ports.ts`) (AC: 1, 2)
  - [x] Add `KnowledgeIndexReader` type with `read(): Promise<KnowledgeIndex>` method
  - [x] Export alongside existing ports — do NOT remove any existing port

- [x] **Task 2: Implement `json-index-reader` adapter** (`src/adapters/index/json-index-reader.ts`) (AC: 1, 2)
  - [x] `createJsonIndexReader(indexDirectory?)` factory — default path `.cache/knowledge-index/index.json` (same directory convention as `createJsonIndexWriter`)
  - [x] Read and parse `index.json` with `fs.readFile` + `JSON.parse`
  - [x] If file is missing (`ENOENT`) or JSON is malformed, throw an Error (retrieval-service catches and maps to `index_unavailable`)
  - [x] Do NOT validate chunk contents — trust the writer wrote a valid `KnowledgeIndex`

- [x] **Task 3: Implement `retrieveRelevantChunks` application service** (`src/application/retrieval-service.ts`) (AC: 1, 2, 3)
  - [x] Function signature: `retrieveRelevantChunks(question: string, options: RetrieveOptions): Promise<RetrieveResult>`
  - [x] `RetrieveOptions` has `reader: KnowledgeIndexReader` and optional `topK?: number` (default 5)
  - [x] `RetrieveResult` is a discriminated union: `{ ok: true; chunks: SourceChunk[] }` | `{ ok: false; code: "index_unavailable"; message: string }`
  - [x] Catch any error from `reader.read()` and return `{ ok: false, code: "index_unavailable", message: error.message }`
  - [x] Score each chunk: count how many lowercase question words appear in `chunk.textExcerpt.toLowerCase()` (simple term overlap — vector DB is explicitly deferred per architecture)
  - [x] Filter out chunks with score 0 (zero matching terms)
  - [x] Sort by score descending, return top `topK` chunks
  - [x] Return `{ ok: true, chunks: [] }` when no chunks score > 0 (not an error — unsupported-answer path)
  - [x] Log `retrieval_complete` info event if logger provided: `{ retrievedCount, totalChunks, question: question.substring(0, 80) }` (privacy-limited per AD-11)

- [x] **Task 4: Write tests for retrieval service** (`src/application/retrieval-service.test.ts`) (AC: 1, 2, 3)
  - [x] Test: relevant chunks returned when question words match `textExcerpt`
  - [x] Test: returns `ok: false, code: "index_unavailable"` when reader throws
  - [x] Test: returns `ok: true, chunks: []` when no chunks match question
  - [x] Test: respects `topK` limit (returns at most `topK` chunks)
  - [x] Test: chunks sorted by relevance score descending
  - [x] Test: emits `retrieval_complete` log with correct counts
  - [x] Verify all 86+ existing tests still pass after port change

- [x] **Task 5: Write tests for json-index-reader adapter** (`src/adapters/index/json-index-reader.test.ts`) (AC: 1, 2)
  - [x] Test: reads and parses a valid `index.json` file
  - [x] Test: throws when file does not exist (`ENOENT`)
  - [x] Test: throws when file contains invalid JSON

#### Review Findings

- [x] [Review][Defer] No runtime schema validation on `JSON.parse` cast in `json-index-reader.ts` [`src/adapters/index/json-index-reader.ts:12`] — deferred, prototype trust model; add Zod/schema validation when production hardening is prioritized
- [x] [Review][Defer] Naive substring matching: "cat" matches "category" (no word-boundary tokenization) [`src/application/retrieval-service.ts:30`] — deferred, intentional per architecture (vector DB explicitly deferred in ARCHITECTURE-SPINE.md#Deferred)
- [x] [Review][Defer] Negative `topK` silently returns wrong slice count (e.g., topK=-1 → all-but-last chunks) [`src/application/retrieval-service.ts:15`] — deferred, internal API with no user-controlled input in v1; clamp when topK becomes user-configurable

## Dev Notes

### Architecture Constraints (MUST NOT violate)

- **AD-1 hexagonal direction**: `retrieval-service.ts` is an application service — it MUST NOT import `fs`, path, or any parser library. Only imports from `@/src/domain/ports` and `@/src/domain/types`.
- **AD-5 file-backed index boundary**: Retrieval reads exclusively from `.cache/knowledge-index/index.json`. Never scan raw knowledge folders at request time.
- **AD-11 privacy-limited logs**: Log only `retrievedCount`, `totalChunks`, and a truncated question prefix (max 80 chars). Never log `textExcerpt` content in production logs.
- **Vector DB is deferred**: Do NOT add embedding libraries. Simple term-overlap keyword matching is correct for this story. See architecture Deferred table.

### Retrieval Algorithm (canonical for this prototype)

```ts
function scoreChunk(question: string, chunk: SourceChunk): number {
  const words = question.toLowerCase().split(/\s+/).filter(Boolean);
  const text = chunk.textExcerpt.toLowerCase();
  return words.filter(w => text.includes(w)).length;
}
```

Score = count of unique question words found in `textExcerpt`. Filter score === 0. Sort descending. Slice to `topK`.

### Port Addition Pattern (follow existing style)

Current `ports.ts` exports: `KnowledgeSourceScanner`, `SourceParser`, `KnowledgeIndexWriter`, `OperationalLogger`, `KnowledgeRootStatusChecker`, `IndexingService`, `GeminiImagePart`, `GeminiGenerateResult`, `GeminiAdapter`.

Add after `KnowledgeIndexWriter`:
```ts
export type KnowledgeIndexReader = {
  read(): Promise<KnowledgeIndex>;
};
```

### json-index-reader Pattern (mirror json-index-writer)

`json-index-writer` creates with `createJsonIndexWriter(indexDirectory?)`. Mirror this:
```ts
export function createJsonIndexReader(
  indexPath = path.resolve(process.cwd(), ".cache", "knowledge-index", "index.json")
): KnowledgeIndexReader {
  return {
    read: async () => {
      const raw = await fs.readFile(indexPath, "utf8");
      return JSON.parse(raw) as KnowledgeIndex;
    }
  };
}
```

Note: `json-index-writer` uses `indexDirectory` (folder path) and appends `index.json` internally. The reader can accept the full file path directly, or use the same directory convention. Either is acceptable — be consistent internally.

### retrieval-service.ts Shape

```ts
import type { KnowledgeIndexReader, OperationalLogger } from "@/src/domain/ports";
import type { SourceChunk } from "@/src/domain/types";

export type RetrieveOptions = {
  reader: KnowledgeIndexReader;
  logger?: OperationalLogger;
  topK?: number;
};

export type RetrieveResult =
  | { ok: true; chunks: SourceChunk[] }
  | { ok: false; code: "index_unavailable"; message: string };

export async function retrieveRelevantChunks(question: string, options: RetrieveOptions): Promise<RetrieveResult> {
  // ...
}
```

### Test Helper Pattern (mirror indexing-service.test.ts)

```ts
function readerFor(index: KnowledgeIndex): KnowledgeIndexReader {
  return { read: async () => index };
}

function failingReader(message = "index not found"): KnowledgeIndexReader {
  return { read: async () => { throw new Error(message); } };
}
```

Use `loggerFor()` pattern from `indexing-service.test.ts` (both `warn` and `info`).

### Files to Modify (UPDATE — read before touching)

| File | Change |
|------|--------|
| `src/domain/ports.ts` | Add `KnowledgeIndexReader` export (append after `KnowledgeIndexWriter`) |

### Files to Create (NEW)

| File | Purpose |
|------|---------|
| `src/adapters/index/json-index-reader.ts` | Filesystem adapter implementing `KnowledgeIndexReader` |
| `src/adapters/index/json-index-reader.test.ts` | Adapter unit tests |
| `src/application/retrieval-service.ts` | Application service implementing term-overlap retrieval |
| `src/application/retrieval-service.test.ts` | Service unit tests |

### Test Framework

- Vitest 4.1.9 (`vitest run`), no separate config needed
- All test files use `describe` / `it` / `expect` imported from `vitest` — no Jest globals
- Tests are pure unit tests — no `fs` mocking needed in service tests (reader port handles it)
- Adapter tests for `json-index-reader` WILL need real filesystem or `vi.mock("node:fs/promises")`
- Baseline: 86+ tests pass — run `npm test` before and after changes; count must not regress

### Previous Story Intelligence (from 2.6)

- `OperationalLogger` interface now has both `warn()` and `info()` — any test `loggerFor()` must implement both
- `KnowledgeIndex` shape: `{ generatedAt, root, chunks, skippedSources, scannedCount, indexedSourceCount }` — do not add fields to this type in this story
- `json-index-writer` writes with atomic rename (`pid.timestamp.tmp` → final) — reader just needs `readFile`
- Test pattern: use factory functions (`readerFor`, `failingReader`) — avoid class-based mocks

### Project Structure Notes

- `src/adapters/index/` already has `json-index-adapter.ts` (writer) and its test — reader goes in same folder
- `src/application/` already has `indexing-service.ts` — retrieval service goes alongside
- No `chat-service.ts` yet — retrieval service is standalone (ChatService wires it in story 3.3)
- Do NOT create `chat-service.ts` or wire into routes — that is story 3.3's scope

### References

- [Architecture AD-5: File-backed index boundary](..//planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-5)
- [Architecture Deferred: Vector database](..//planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#Deferred)
- [Solution Design: Runtime Flow step 3](..//planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md#Runtime-Flow)
- [Source: `src/domain/ports.ts`] — existing port shapes
- [Source: `src/domain/types.ts`] — `SourceChunk`, `KnowledgeIndex` shapes
- [Source: `src/adapters/index/json-index-adapter.ts`] — writer pattern to mirror
- [Source: `src/application/indexing-service.test.ts`] — test helper patterns to reuse

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

### Completion Notes List

- Added `KnowledgeIndexReader` port to `src/domain/ports.ts` (after `KnowledgeIndexWriter`, no existing exports removed)
- Created `src/adapters/index/json-index-reader.ts` with `createJsonIndexReader()` factory; mirrors writer pattern; throws on ENOENT or malformed JSON
- Created `src/application/retrieval-service.ts` with term-overlap scoring (no vector library per AD-5 deferred); topK=5 default; privacy-limited log (question truncated to 80 chars)
- All 3 ACs covered: happy path returns chunks with metadata, index_unavailable on reader error, empty chunks (not error) when no match
- Tests: 15 new tests added; total suite 101/101 pass (up from 86 baseline)

### File List

- `src/domain/ports.ts` (modified — added `KnowledgeIndexReader`)
- `src/adapters/index/json-index-reader.ts` (new)
- `src/adapters/index/json-index-reader.test.ts` (new)
- `src/application/retrieval-service.ts` (new)
- `src/application/retrieval-service.test.ts` (new)
