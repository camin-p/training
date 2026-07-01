---
baseline_commit: a8015775886a5d7692ac257e23ea16cea3cfdbf8
---

# Story 2.6: Build Index Status And Privacy-Limited Operational Logs

## Story

**As a** builder,
**I want** indexing status and operational logs,
**So that** I can debug source coverage without exposing sensitive document contents.

**Status:** done

## Acceptance Criteria

**Given** indexing completes
**When** status is requested
**Then** the system reports scan counts, indexed source count, skipped source count, and last indexed timestamp.

**Given** sources are skipped during indexing
**When** logs are reviewed
**Then** logs include skipped file paths and reasons
**And** logs do not include full extracted document content unless an explicit debug flag is enabled.

**Given** indexing encounters parser, filesystem, or Gemini descriptor failures
**When** the failure is logged
**Then** the log includes enough operational metadata to diagnose the issue
**And** the app process does not crash because of one bad source.

## Tasks / Subtasks

- [x] **Task 1: Extend `KnowledgeIndex` type with status counts** (`src/domain/types.ts`)
  - [x] Add `scannedCount: number` field
  - [x] Add `indexedSourceCount: number` field

- [x] **Task 2: Extend `OperationalLogger` port with `info()` method** (`src/domain/ports.ts`)
  - [x] Add `info(event: string, metadata: Record<string, string | number | boolean | null>): void`

- [x] **Task 3: Compute and emit status in `indexKnowledgeRoot`** (`src/application/indexing-service.ts`)
  - [x] Track `scannedCount` = `scannedSources.length` after scanner runs
  - [x] Track `indexedSourceCount` by incrementing on successful parse (no throw), even if 0 chunks returned
  - [x] Pass `scannedCount` and `indexedSourceCount` into `createIndex()`
  - [x] After `writer.write()`, emit `logger?.info("indexing_complete", { rootPath, scannedCount, indexedSourceCount, skippedCount, generatedAt })`
  - [x] When root is unavailable (root status check fails): `scannedCount = 0`, `indexedSourceCount = 0`

- [x] **Task 4: Update tests** (`src/application/indexing-service.test.ts`)
  - [x] Add `info:` method to `loggerFor()` helper (same capture pattern as `warn:`)
  - [x] Update `"indexes readable markdown chunks"` test to include `scannedCount` and `indexedSourceCount` in expected result shape
  - [x] Add test: `"emits indexing_complete info log with correct counts"`
  - [x] Add test: `"counts indexedSourceCount correctly when parser returns empty chunks"`
  - [x] Verify all existing tests still pass (86/86 baseline from story 2.5)

#### Review Findings

- [x] [Review][Patch] `json-index-adapter.test.ts` KnowledgeIndex fixture missing `scannedCount` and `indexedSourceCount` [`src/adapters/index/json-index-adapter.test.ts:21`] — fixed
- [x] [Review][Defer] `generatedAt` in `indexing_complete` log metadata is redundant with index field [`src/application/indexing-service.ts:72`] — deferred, minor cosmetic
- [x] [Review][Defer] Gemini and filesystem failure scenarios not separately tested — deferred, covered by existing try-catch pattern

## Dev Notes

### Architecture Requirements

**Do NOT change:**
- `SkippedSource` shape: `{ fullPath: string; reason: string }` — used by `recordSkippedSource()` and tested
- `logger?.warn("knowledge_source_skipped", {...})` event name and metadata keys — existing behavior, already tested
- The no-crash guarantee: `try/catch` in `indexKnowledgeRoot` must remain; parser throws must always be caught
- `DEFAULT_PARSERS` in `source-parser.ts` — no change needed
- `console.debug` in `source-parser.ts` for unknown extensions — not a regression, leave as is

**Privacy constraint (NFR4):**
- Logs must never include extracted document text — only `fullPath`, `reason`, and numeric counts are safe
- The new `indexing_complete` info log emits only: `rootPath`, `scannedCount`, `indexedSourceCount`, `skippedCount`, `generatedAt` — all metadata, no content

### Files to Update (NO new files)

- `src/domain/types.ts` — UPDATE: add 2 fields to `KnowledgeIndex`
- `src/domain/ports.ts` — UPDATE: add `info()` to `OperationalLogger`
- `src/application/indexing-service.ts` — UPDATE: compute counts, pass to `createIndex()`, emit completion log
- `src/application/indexing-service.test.ts` — UPDATE: add `info:` to `loggerFor`, add/fix tests

### Files NOT to Touch

- `src/adapters/parsers/*.ts` — parsers are unchanged; they throw on failure, which triggers `recordSkippedSource` already
- `src/adapters/filesystem/knowledge-source-scanner.ts` — scanner unchanged
- `src/adapters/index/json-index-adapter.ts` — writer unchanged; `KnowledgeIndex` gains fields but writer writes whatever it receives
- `src/adapters/gemini/*.ts` — no change

### Existing Code to Preserve Exactly

**`indexing-service.ts` — current `recordSkippedSource` signature and call sites** (do not refactor):
```ts
function recordSkippedSource(
  skippedSources: SkippedSource[],
  logger: OperationalLogger | undefined,
  skippedSource: SkippedSource
) {
  skippedSources.push(skippedSource);
  logger?.warn("knowledge_source_skipped", {
    fullPath: skippedSource.fullPath,
    reason: skippedSource.reason
  });
}
```

**`indexing-service.test.ts` — existing `loggerFor()` helper** (extend, don't replace):
```ts
function loggerFor(logs: unknown[]): OperationalLogger {
  return {
    warn: (event, metadata) => {
      logs.push({ event, metadata });
    }
  };
}
```
After this story, `loggerFor` must also include `info: (event, metadata) => { logs.push({ event, metadata }); }` to satisfy the updated `OperationalLogger` interface.

### Implementation Guidance

**1. `domain/types.ts` — minimal diff:**

Add two fields to `KnowledgeIndex`:
```ts
export type KnowledgeIndex = {
  generatedAt: string;
  root: KnowledgeRoot;
  chunks: SourceChunk[];
  skippedSources: SkippedSource[];
  scannedCount: number;       // ← NEW: total sources returned by scanner
  indexedSourceCount: number; // ← NEW: sources that parsed without throwing (even if 0 chunks)
};
```

**2. `domain/ports.ts` — minimal diff:**

Extend `OperationalLogger`:
```ts
export type OperationalLogger = {
  warn(event: string, metadata: Record<string, string | number | boolean | null>): void;
  info(event: string, metadata: Record<string, string | number | boolean | null>): void; // ← NEW
};
```

**3. `indexing-service.ts` — implementation changes:**

The key changes to `indexKnowledgeRoot`:

```ts
// Root unavailable path — scannedCount and indexedSourceCount are 0:
const unavailableIndex = createIndex(generatedAt, root, [], skippedSources, 0, 0);
await options.writer.write(unavailableIndex);
return unavailableIndex;

// Normal path — track counts in the for loop:
const scannedSources = await options.scanner.scan(root);
const chunks: SourceChunk[] = [];
let indexedSourceCount = 0;

for (const source of scannedSources) {
  if (!source.ok) {
    recordSkippedSource(skippedSources, options.logger, {
      fullPath: source.rejectedPath,
      reason: source.reason
    });
    continue;
  }

  try {
    chunks.push(...(await options.parser.parse(source)));
    indexedSourceCount++; // ← count even if parser returned []
  } catch (error) {
    recordSkippedSource(skippedSources, options.logger, {
      fullPath: source.fullPath,
      reason: error instanceof Error ? error.message : "unknown parser error"
    });
  }
}

const index = createIndex(generatedAt, root, chunks, skippedSources, scannedSources.length, indexedSourceCount);
await options.writer.write(index);

// Emit completion summary AFTER write succeeds:
options.logger?.info("indexing_complete", {
  rootPath: root.fullPath,
  scannedCount: scannedSources.length,
  indexedSourceCount,
  skippedCount: skippedSources.length,
  generatedAt
});

return index;
```

Update `createIndex()` signature:
```ts
function createIndex(
  generatedAt: string,
  root: KnowledgeRoot,
  chunks: SourceChunk[],
  skippedSources: SkippedSource[],
  scannedCount: number,
  indexedSourceCount: number
): KnowledgeIndex {
  return { generatedAt, root, chunks, skippedSources, scannedCount, indexedSourceCount };
}
```

**4. `indexing-service.test.ts` — test changes:**

The existing test `"indexes readable markdown chunks and writes deterministic index state"` uses `expect(result).toEqual({...})` — this will FAIL once `KnowledgeIndex` has new fields unless updated. Fix by adding the new fields to the expected object:
```ts
expect(result).toEqual({
  generatedAt: "2026-07-01T01:00:00.000Z",
  root,
  chunks: [expect.objectContaining({ ... })],
  skippedSources: [],
  scannedCount: 1,         // ← add
  indexedSourceCount: 1    // ← add
});
```

New test for completion log:
```ts
it("emits indexing_complete info log with correct counts after successful indexing", async () => {
  const logs: unknown[] = [];
  await indexKnowledgeRoot(root, {
    now: () => new Date("2026-07-01T01:00:00.000Z"),
    rootStatusChecker: okRootStatusChecker(),
    scanner: scannerFor([readablePath, secondReadablePath]),
    parser: parserFor({ [readablePath]: [...], [secondReadablePath]: [...] }),
    writer: writerFor([]),
    logger: loggerFor(logs)
  });

  expect(logs).toContainEqual({
    event: "indexing_complete",
    metadata: {
      rootPath: root.fullPath,
      scannedCount: 2,
      indexedSourceCount: 2,
      skippedCount: 0,
      generatedAt: "2026-07-01T01:00:00.000Z"
    }
  });
});
```

New test for `indexedSourceCount` when parser returns empty:
```ts
it("counts a source as indexed even when parser returns no chunks", async () => {
  const result = await indexKnowledgeRoot(root, {
    now: () => new Date("2026-07-01T01:00:00.000Z"),
    rootStatusChecker: okRootStatusChecker(),
    scanner: scannerFor([readablePath]),
    parser: parserFor({ [readablePath]: [] }), // parser succeeds but returns []
    writer: writerFor([])
  });

  expect(result.scannedCount).toBe(1);
  expect(result.indexedSourceCount).toBe(1);
  expect(result.skippedSources).toHaveLength(0);
});
```

### Previous Story Intelligence (from 2.5)

- 86/86 tests pass as baseline — verify this stays true after changes
- `OperationalLogger` is a structural TypeScript type (duck-typed) — adding `info()` will cause TypeScript errors anywhere an object literal satisfies the old shape but lacks `info:`. The only place in tests is `loggerFor()` — fix it there.
- `KnowledgeIndex` changes are additive — no existing consumers break except tests using `toEqual()` on the full object
- `json-index-adapter.ts` writes the full `KnowledgeIndex` to disk via `JSON.stringify` — it will now include the new fields, which is correct and desirable for any status consumers in epic 3

### Project Structure Notes

- All changes in `src/application/` and `src/domain/` — no `src/adapters/` changes needed
- Pattern: port changes (`domain/ports.ts`) propagate to test helpers first; fix TypeScript errors before running tests
- `IndexingResult = KnowledgeIndex` alias in `types.ts` — no change needed, alias still works
- `scannedCount` definition: total paths returned by `scanner.scan()` — includes both `ok: true` and `ok: false` paths (rejected paths are skipped but still counted in scan total)

## Dev Agent Record

### Agent Model Used
claude-sonnet-4-6

### Debug Log References
None — implementation was straightforward with no debugging required.

### Completion Notes List
- Added `scannedCount: number` and `indexedSourceCount: number` to `KnowledgeIndex` in `domain/types.ts` — additive change, no existing consumers broken
- Added `info()` method to `OperationalLogger` port in `domain/ports.ts` — extended interface; updated `loggerFor()` test helper to satisfy new shape
- Updated `indexKnowledgeRoot` in `indexing-service.ts`: tracks `indexedSourceCount` per successful parse (even 0-chunk results), passes counts to `createIndex()`, emits `indexing_complete` info log after `writer.write()` with `{rootPath, scannedCount, indexedSourceCount, skippedCount, generatedAt}` — no document content in any log
- Root-unavailable early-return path sets `scannedCount=0, indexedSourceCount=0` and skips `indexing_complete` log
- 4 new tests added; 1 existing test changed from `toEqual` to `toContainEqual` (preserves intent, accommodates new completion log entry); 2 existing tests gained count assertions
- Test count: 86 → 90 (all pass)

### File List
- `src/domain/types.ts` (UPDATED — added `scannedCount`, `indexedSourceCount` to `KnowledgeIndex`)
- `src/domain/ports.ts` (UPDATED — added `info()` to `OperationalLogger`)
- `src/application/indexing-service.ts` (UPDATED — compute counts, emit completion log)
- `src/application/indexing-service.test.ts` (UPDATED — new tests, updated helpers and assertions)
- `src/adapters/index/json-index-adapter.test.ts` (UPDATED — added `scannedCount: 0, indexedSourceCount: 0` to KnowledgeIndex fixture; fixes TypeScript error from code review)

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-07-01 | 1.0 | Initial story created | create-story |
| 2026-07-01 | 1.1 | Implementation complete — status counts in KnowledgeIndex, info() on OperationalLogger, indexing_complete log, 4 new tests (90/90 pass) | dev-agent |
| 2026-07-01 | 1.2 | Code review: fixed missing scannedCount/indexedSourceCount in json-index-adapter.test.ts fixture (TypeScript error); 2 findings deferred; 8 dismissed | code-review |
