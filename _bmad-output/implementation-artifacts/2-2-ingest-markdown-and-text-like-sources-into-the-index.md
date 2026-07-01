---
baseline_commit: 725e56127e5251287aa82c5b79e0082fe471505e
---

# Story 2.2: Ingest Markdown And Text-Like Sources Into The Index

Status: done

## Story

As a builder,
I want Markdown files in the configured folder to become searchable source chunks,
so that the prototype can prove retrieval with a simple source type first.

## Acceptance Criteria

1. Given the configured folder contains readable Markdown files, when indexing runs, then the system extracts text content from those files and writes source chunks to `.cache/knowledge-index/`.
2. Given a Markdown source is indexed, when its index records are inspected, then each record includes `chunkId`, `sourceId`, `fullPath`, `fileType`, text excerpt, and timestamps.
3. Given a Markdown file is unreadable, when indexing runs, then that file is skipped and the skip reason is logged without crashing the indexing process.

## Tasks / Subtasks

- [x] Add index domain types and ports (AC: 1, 2, 3)
  - [x] Define `SourceChunk`, `SourceFileType`, index metadata, and skipped-source result types in `src/domain/types.ts`.
  - [x] Define application-facing parser/indexing ports in `src/domain/ports.ts` without importing filesystem or adapter details into application code.
  - [x] Keep `Reference.fileType` compatible with indexed Markdown chunks; do not create a second incompatible file-type enum.
- [x] Implement Markdown/text-like parsing and chunking (AC: 1, 2)
  - [x] Add a parser adapter for `.md`, `.markdown`, and plain text-like sources that reads UTF-8 content directly.
  - [x] Split readable content into deterministic source chunks with stable `chunkId` and `sourceId` values.
  - [x] Include guarded absolute `fullPath`, `fileType: "markdown"` for Markdown sources, `textExcerpt`, `createdAt`, and `updatedAt` on each chunk.
  - [x] Preserve enough excerpt text for later retrieval while avoiding operational logs that contain full document content.
- [x] Implement bounded folder scanning and file-backed JSON index writing (AC: 1, 2, 3)
  - [x] Reuse `resolveDefaultKnowledgeRoot`, `checkKnowledgeRootStatus`, and `guardKnowledgePath` from `src/adapters/filesystem/knowledge-root-adapter.ts`.
  - [x] Recursively scan only configured knowledge roots and only approve files after the existing guard accepts the path.
  - [x] Write generated index state under `.cache/knowledge-index/` using a deterministic JSON shape.
  - [x] Treat `.cache/knowledge-index/` as generated state; do not use it as the source corpus.
- [x] Handle unreadable/unsupported files without crashing (AC: 3)
  - [x] Skip unreadable Markdown/text-like files with a `path` and `reason` in the indexing result.
  - [x] Continue indexing remaining files after one file fails.
  - [x] Ignore unsupported file extensions in this story unless they are needed for skip telemetry; PDF, Word, Excel, and image extraction belong to later stories.
- [x] Add focused automated coverage (AC: 1, 2, 3)
  - [x] Test that readable Markdown files produce JSON index chunks with required metadata.
  - [x] Test recursive in-root scanning and rejection/avoidance of outside-root paths through the existing guard.
  - [x] Test unreadable file handling records a skip reason and still indexes other readable files.
  - [x] Test deterministic IDs/output for the same input paths and content.
- [x] Run validation before completion (AC: 1, 2, 3)
  - [x] Run `npm test`.
  - [x] Run `npm run lint`.
  - [x] Run `npm run build`.

### Review Findings

- [x] [Review][Patch] Guard directories before recursive scanning and handle unreadable directories.
- [x] [Review][Patch] Write generated JSON indexes atomically to avoid partial reads.
- [x] [Review][Patch] Add privacy-limited skip logging for unreadable or rejected sources.
- [x] [Review][Patch] Reuse default root resolver/status checker in the indexing path.
- [x] [Review][Patch] Add deterministic ID coverage and chunk-size boundary protection.
- [x] [Review][Patch] Define symlinked Markdown file behavior for outside-root targets.

## Dev Notes

### Architecture Requirements

- Preserve hexagonal dependency direction. Indexing policy belongs in `src/application/indexing-service.ts`; filesystem traversal, parser reads, and JSON persistence belong behind adapters. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1---Hexagonal-dependency-direction`]
- Use the file-backed JSON index under `.cache/knowledge-index/` as the retrieval boundary. Index records must carry `chunkId`, `sourceId`, `fullPath`, `fileType`, optional locator metadata, text excerpt or image descriptor, and timestamps. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-5---File-backed-index-as-the-retrieval-boundary`]
- v1 knowledge roots resolve under `knowledge-folders/default/`; every scanned file path must be normalized and rejected unless it remains inside a configured root. Reuse the guard from Story 2.1 instead of inventing path checks. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-4---Repo-local-configured-knowledge-roots`]
- Logs and indexing results may include filenames and skip reasons, but must not log full extracted document content unless a later explicit debug flag enables it. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-11---Privacy-limited-operational-logging`]
- MVP targets a local/internal Node runtime with filesystem access. Do not optimize this story for serverless storage semantics. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-12---Localinternal-Node-runtime-first`]

### Existing Code To Preserve

- `src/adapters/filesystem/knowledge-root-adapter.ts` owns default root resolution, folder status checks, lexical and realpath path guarding, and symlink/junction escape rejection. Build scanning/indexing on top of this adapter.
- `src/domain/types.ts` already owns `Reference`, `ChatErrorCode`, `AgentResponse`, `KnowledgeRoot`, `KnowledgeRootStatus`, and `GuardedKnowledgePath`. Extend it for source chunks/indexing instead of creating parallel contracts.
- `src/domain/ports.ts` is empty and is the right place to add parser/index writer/scanner ports if application code needs abstractions.
- `app/api/agent/chat/route.ts` is still a chat request adapter. This story does not require changing chat response behavior, retrieval, Gemini calls, or browser-visible UI.

### Implementation Guidance

- Recommended modules:
  - `src/application/indexing-service.ts` for orchestration and result aggregation.
  - `src/adapters/parsers/markdown-parser.ts` for direct UTF-8 Markdown/text reads.
  - `src/adapters/index/json-index-adapter.ts` for `.cache/knowledge-index/` persistence.
  - `src/adapters/filesystem/knowledge-source-scanner.ts` for recursive in-root scan using the Story 2.1 guard.
- Keep IDs deterministic. A practical approach is to derive `sourceId` from the normalized guarded `fullPath` and `chunkId` from `sourceId` plus chunk ordinal.
- Keep chunking simple for v1. Use deterministic paragraph or character-window chunks with a max size small enough for later retrieval/Gemini context, and document the chosen behavior in tests.
- The index JSON should be easy for Story 3.1 retrieval to load. Prefer a single object with `generatedAt`, `root`, `chunks`, and `skippedSources` over scattered ad hoc files unless existing code pushes otherwise.
- Do not add parser libraries for this story. Markdown and text-like files can be read directly with Node filesystem APIs. PDF, Word, Excel, and image ingestion are explicitly later stories.

### Testing Requirements

- Use Vitest, matching the current test setup.
- Prefer dependency injection or temporary test directories for filesystem behavior so tests are deterministic on Windows.
- Include at least one test where an unreadable/read-failing source is skipped while another Markdown file is indexed successfully.
- Run `npm test`, `npm run lint`, and `npm run build` before moving the story to review.

### Previous Story Intelligence

- Story 2.1 added server-side `KnowledgeRoot`, `KnowledgeRootStatus`, and `GuardedKnowledgePath` types plus `resolveDefaultKnowledgeRoot`, `checkKnowledgeRootStatus`, and `guardKnowledgePath`.
- Story 2.1 review hardened path guarding against symlink/junction escape and root-prefix lookalike paths. Do not weaken or bypass those checks during scanning.
- Story 2.1 tests use injected filesystem adapters to avoid flaky platform permission behavior. Reuse that style for unreadable source coverage.
- Recent commits show the project favors small focused modules with nearby Vitest files and validates with `npm test`, `npm run lint`, and `npm run build`.

### References

- `_bmad-output/planning-artifacts/epics.md#Story-2.2-Ingest-Markdown-And-Text-Like-Sources-Into-The-Index`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md`
- `_bmad-output/planning-artifacts/prds/prd-ford-training-2026-06-30/prd.md`
- `_bmad-output/implementation-artifacts/2-1-configure-and-guard-the-knowledge-folder.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- 2026-07-01: Captured baseline commit `725e56127e5251287aa82c5b79e0082fe471505e`.
- 2026-07-01: Started implementation and moved story to in-progress.
- 2026-07-01: Added failing indexing, Markdown parser, scanner, and JSON index adapter tests before implementation.
- 2026-07-01: `npm test` initially failed for missing implementation modules, confirming red phase.
- 2026-07-01: Implemented indexing service orchestration, Markdown/text parser, guarded recursive scanner, JSON index writer, and index domain contracts.
- 2026-07-01: `npm test` passed with 8 files and 39 tests.
- 2026-07-01: `npm run lint` passed.
- 2026-07-01: `npm run build` passed with Next.js 16.2.9.
- 2026-07-01: Code review identified scanner directory escape/unreadable-directory handling, non-atomic index writes, missing skip logging, missing root status checker reuse, deterministic ID coverage gaps, and chunk-size boundary risk.
- 2026-07-01: Addressed review findings with guarded directory traversal, unreadable directory skip results, atomic temp-file index writes, operational skip logging, default root status checker adapter, symlinked file rejection coverage, and chunk-size validation.
- 2026-07-01: Post-review `npm test` passed with 9 files and 47 tests.
- 2026-07-01: Post-review `npm run lint` passed.
- 2026-07-01: Post-review `npm run build` passed with Next.js 16.2.9.

### Completion Notes List

- Added source chunk, skipped source, and generated knowledge index contracts while reusing the existing `Reference.fileType` union.
- Added an application indexing service that aggregates guarded scanner output, parser chunks, skipped paths/reasons, and writes deterministic generated index state.
- Added Markdown/text-like direct UTF-8 parsing with deterministic SHA-256-based source IDs and ordinal chunk IDs.
- Added recursive in-root scanning for `.md`, `.markdown`, `.txt`, and `.text` files using the Story 2.1 path guard, plus JSON index persistence under `.cache/knowledge-index/index.json`.
- Added focused Vitest coverage for indexing success, rejected paths, unreadable source continuation, Markdown chunk metadata, recursive scanning, and JSON persistence.
- Hardened scanner and writer behavior after review: directories are guarded before recursion, unreadable directories are skipped without aborting, symlinked Markdown files resolving outside-root are rejected, and index writes use temp-file rename.
- Added privacy-limited operational skip logging and root status checking support so indexing can report missing/unreadable roots without scanning.

### File List

- `_bmad-output/implementation-artifacts/2-2-ingest-markdown-and-text-like-sources-into-the-index.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `src/adapters/filesystem/knowledge-source-scanner.test.ts`
- `src/adapters/filesystem/knowledge-source-scanner.ts`
- `src/adapters/filesystem/knowledge-root-status-checker.test.ts`
- `src/adapters/filesystem/knowledge-root-status-checker.ts`
- `src/adapters/index/json-index-adapter.test.ts`
- `src/adapters/index/json-index-adapter.ts`
- `src/adapters/parsers/markdown-parser.test.ts`
- `src/adapters/parsers/markdown-parser.ts`
- `src/application/indexing-service.test.ts`
- `src/application/indexing-service.ts`
- `src/domain/ports.ts`
- `src/domain/types.ts`

## Change Log

- 2026-07-01: Story created with implementation context.
- 2026-07-01: Implemented Markdown/text-like indexing foundation and moved story to review.
- 2026-07-01: Addressed code review findings and moved story to done.

## Senior Developer Review (AI)

Outcome: Approve

Review date: 2026-07-01

### Action Items

- None.

### Notes

- Reviewed implementation against Story 2.2 acceptance criteria and current diff using Blind Hunter, Edge Case Hunter, and Acceptance Auditor review layers.
- Review findings were patched before approval: scanner now guards directories before recursion, records unreadable directories as skipped sources, rejects symlinked Markdown files that resolve outside root, and uses deterministic canonical sorting.
- JSON index writes now use a temporary file followed by rename to avoid partial index reads.
- Indexing now supports privacy-limited skip logging and optional root status checks using the Story 2.1 knowledge root helpers.
- Final checks after review: `npm test`, `npm run lint`, and `npm run build` passed.
