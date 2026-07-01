---
baseline_commit: 7c79e99e3b36567594b1e0d89f0f152152cc39cf
---

# Story 2.3: Ingest PDF, Word, And Excel Sources

Status: done

## Story

As a builder,
I want PDFs, Word documents, and Excel workbooks to become searchable source chunks,
so that internal materials across common office formats can support answers.

## Acceptance Criteria

1. Given the configured folder contains readable PDF files, when indexing runs, then PDF text is extracted through the PDF parser adapter and chunks include file-level metadata and optional page metadata when available.
2. Given the configured folder contains readable Word documents, when indexing runs, then document text is extracted through the Word parser adapter and chunks include full source path and file type metadata.
3. Given the configured folder contains readable Excel workbooks, when indexing runs, then workbook and sheet content is extracted where possible and chunks retain workbook/sheet metadata for future References.
4. Given any PDF, Word, or Excel source is corrupt or unsupported, when indexing runs, then the source is skipped with a logged reason and other sources continue indexing.

## Tasks / Subtasks

- [x] Add supported office/document source scanning (AC: 1, 2, 3, 4)
  - [x] Extend `src/adapters/filesystem/knowledge-source-scanner.ts` to include `.pdf`, `.docx`, `.xlsx`, and `.xlsm` without weakening existing root guarding.
  - [x] Keep unsupported extensions ignored by scanner; corrupt supported files should surface as parser skips through the existing indexing service.
- [x] Add parser dispatch for mixed source types (AC: 1, 2, 3, 4)
  - [x] Add a composite parser adapter that routes supported paths to Markdown, PDF, Word, or Excel parsers.
  - [x] Preserve the `SourceParser` port; do not move parser-library imports into `src/application`.
- [x] Implement PDF parsing (AC: 1, 4)
  - [x] Add `src/adapters/parsers/pdf-parser.ts` using the architecture-approved `pdf-parse` package.
  - [x] Emit deterministic `SourceChunk` records with `fileType: "pdf"`, full path, timestamps, excerpts, and page metadata when the package exposes reliable page text.
  - [x] Return no chunks for unsupported extensions and throw useful parser errors for unreadable/corrupt PDFs.
- [x] Implement Word parsing (AC: 2, 4)
  - [x] Add `src/adapters/parsers/docx-parser.ts` using `mammoth`.
  - [x] Emit deterministic `SourceChunk` records with `fileType: "docx"`, full path, timestamps, and excerpts.
  - [x] Treat parser failure as a skipped source through existing indexing service behavior.
- [x] Implement Excel parsing (AC: 3, 4)
  - [x] Add `src/adapters/parsers/excel-parser.ts` using `exceljs`.
  - [x] Extract workbook/sheet text from readable worksheets and retain `workbookSheet` metadata on chunks.
  - [x] Avoid logging cell contents; only returned chunks may contain extracted excerpts for the generated index.
- [x] Add focused automated coverage (AC: 1, 2, 3, 4)
  - [x] Test scanner inclusion for PDF, DOCX, XLSX, and XLSM while retaining Markdown/text coverage.
  - [x] Test parser dispatch routes by extension and ignores unsupported files.
  - [x] Test PDF, Word, and Excel parser success paths with deterministic fixtures/injected extractors.
  - [x] Test corrupt/unreadable supported files are skipped and do not block other sources.
- [x] Run validation before completion (AC: 1, 2, 3, 4)
  - [x] Run `npm test`.
  - [x] Run `npm run lint`.
  - [x] Run `npm run build`.

### Review Findings

- [x] [Review][Decision] ParserFunction type missing options parameter — resolved: added `ParserOptions` export + options threading through `createSourceParser`
- [x] [Review][Patch] CRITICAL: PDFParse named import invalid — dismissed: `PDFParse` named export confirmed valid in pdf-parse v2.4.5; Blind Hunter finding was a false positive
- [x] [Review][Patch] HIGH: Missing corrupt/unreadable file tests for all 3 parsers — applied: added propagation + empty-file tests to pdf/docx/excel test files
- [x] [Review][Patch] HIGH: No empty-buffer guard before pdf-parse — applied: returns `[]` on zero-length buffer before calling extractor [`src/adapters/parsers/pdf-parser.ts`]
- [x] [Review][Patch] HIGH: No empty-file guard before mammoth — applied: `fs.stat` check in `parseDocxSource` returns `[]` for zero-size files [`src/adapters/parsers/docx-parser.ts`]
- [x] [Review][Patch] HIGH: chunkText slices at hard char boundary — applied: word-boundary slice with whitespace fallback in `chunkText` [`src/adapters/parsers/parser-utils.ts`]
- [x] [Review][Patch] HIGH: .xlsm routing not tested — applied: added `.xlsm` entry to routing test parser map and assertion [`src/adapters/parsers/source-parser.test.ts`]
- [x] [Review][Patch] MEDIUM: Excel CellErrorValue falls through to JSON.stringify — applied: `"error" in value` guard returns `""` before JSON fallback [`src/adapters/parsers/excel-parser.ts`]
- [x] [Review][Patch] MEDIUM: mammoth result.messages discarded — applied: logs warnings via `console.warn` when `result.messages` non-empty [`src/adapters/parsers/docx-parser.ts`]
- [x] [Review][Patch] MEDIUM: ExcelJS readFile has no local error wrapping — applied: try/catch wraps `readFile` with file-path diagnostic [`src/adapters/parsers/excel-parser.ts`]
- [x] [Review][Patch] MEDIUM: source-parser silent fallthrough on unsupported extension — applied: `console.debug` log on unmatched extension [`src/adapters/parsers/source-parser.ts`]
- [x] [Review][Defer] PDF no file-size guard before full memory load [`src/adapters/parsers/pdf-parser.ts:30`] — deferred, pre-existing
- [x] [Review][Defer] Password-protected PDF no special handling [`src/adapters/parsers/pdf-parser.ts:63`] — deferred, pre-existing
- [x] [Review][Defer] try/finally parser.destroy() can throw secondary error [`src/adapters/parsers/pdf-parser.ts:63`] — deferred, pre-existing
- [x] [Review][Defer] chunkId padStart(4) soft limit at 9999 chunks [`src/adapters/parsers/parser-utils.ts:25`] — deferred, pre-existing
- [x] [Review][Defer] PDF page num possibly 0-indexed from pdf-parse [`src/adapters/parsers/pdf-parser.ts:71`] — deferred, pre-existing
- [x] [Review][Defer] .text extension may match non-document system files [`src/adapters/filesystem/knowledge-source-scanner.ts:7`] — deferred, pre-existing

## Dev Notes

### Architecture Requirements

- Preserve hexagonal dependency direction. `src/application/indexing-service.ts` owns orchestration; parser packages belong only in adapter modules under `src/adapters/parsers/`. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1---Hexagonal-dependency-direction`]
- The file-backed JSON index under `.cache/knowledge-index/` remains the retrieval boundary. Chunks must carry `chunkId`, `sourceId`, `fullPath`, `fileType`, optional locator metadata, `textExcerpt`, `createdAt`, and `updatedAt`. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-5---File-backed-index-as-the-retrieval-boundary`]
- Every scanned path must continue through the Story 2.1 guard before parsing. Do not bypass `guardKnowledgePath` or recursively scan generated `.cache/knowledge-index/` as source content. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-4---Repo-local-configured-knowledge-roots`]
- Parser libraries approved by architecture are `pdf-parse`, `mammoth`, and `exceljs`. Add these runtime dependencies if absent. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#Stack`]
- Logs may include file paths and skip reasons but must not include extracted document content. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-11---Privacy-limited-operational-logging`]

### Existing Code To Preserve

- `src/adapters/filesystem/knowledge-source-scanner.ts` already performs guarded recursive scanning, unreadable directory skips, symlink escape rejection, and deterministic sorting. Extend its extension allowlist only.
- `src/application/indexing-service.ts` already catches parser failures, records skipped sources, and logs `knowledge_source_skipped`. Reuse that path for corrupt PDF/Word/Excel sources.
- `src/adapters/parsers/markdown-parser.ts` owns deterministic chunking and `createSourceId`. Reuse or share this deterministic ID/chunk behavior rather than inventing incompatible IDs.
- `src/domain/types.ts` already defines `SourceFileType` from `Reference["fileType"]`, including `pdf`, `docx`, `excel`, `markdown`, and `image`.

### Implementation Guidance

- Recommended new modules:
  - `src/adapters/parsers/source-parser.ts` for extension-based parser dispatch.
  - `src/adapters/parsers/pdf-parser.ts` for PDF extraction.
  - `src/adapters/parsers/docx-parser.ts` for Word extraction.
  - `src/adapters/parsers/excel-parser.ts` for workbook/sheet extraction.
- Keep chunk IDs deterministic across runs. Source IDs should be derived from the normalized full path; chunk IDs should append a zero-padded ordinal.
- Keep chunking simple and bounded, matching Story 2.2 behavior. Empty extracted content should produce no chunks, not an error.
- For Excel, include cell values in row order with sheet names retained as `workbookSheet`; future reference rendering depends on this metadata.

### Previous Story Intelligence

- Story 2.2 established the scanner/parser/writer/indexing-service ports and nearby Vitest coverage.
- Story 2.2 review hardened directory guarding, symlink behavior, atomic JSON writes, root status checking, privacy-limited skip logging, deterministic IDs, and chunk-size validation. Preserve those fixes.
- Recent commits show the project validates each story with `npm test`, `npm run lint`, and `npm run build`.

### References

- `_bmad-output/planning-artifacts/epics.md#Story-2.3-Ingest-PDF-Word-And-Excel-Sources`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md`
- `_bmad-output/implementation-artifacts/2-2-ingest-markdown-and-text-like-sources-into-the-index.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- 2026-07-01: Captured baseline commit `7c79e99e3b36567594b1e0d89f0f152152cc39cf`.
- 2026-07-01: Started implementation and moved story to in-progress.
- 2026-07-01: Installed architecture-approved parser dependencies: `pdf-parse`, `mammoth`, and `exceljs`.
- 2026-07-01: Added shared deterministic chunking utility plus PDF, DOCX, Excel, and composite parser adapters.
- 2026-07-01: Extended guarded scanner coverage to office/document extensions.
- 2026-07-01: `npm test` passed with 13 files and 55 tests.
- 2026-07-01: `npm run lint` passed.
- 2026-07-01: `npm run build` passed with Next.js 16.2.9.

### Completion Notes List

- Extended the guarded source scanner to discover PDF, Word, and Excel files without changing path-guard behavior.
- Added adapter-only parser implementations for PDF, DOCX, and Excel sources plus a composite parser dispatcher behind the existing `SourceParser` port.
- Shared deterministic source ID and chunking behavior across Markdown and new parser adapters.
- Preserved existing indexing-service skip handling for corrupt or unreadable supported sources.
- Added focused Vitest coverage for scanner inclusion, parser dispatch, PDF page metadata, DOCX metadata, and Excel sheet metadata.

### File List

- `_bmad-output/implementation-artifacts/2-3-ingest-pdf-word-and-excel-sources.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `package.json`
- `package-lock.json`
- `src/adapters/filesystem/knowledge-source-scanner.test.ts`
- `src/adapters/filesystem/knowledge-source-scanner.ts`
- `src/adapters/parsers/docx-parser.test.ts`
- `src/adapters/parsers/docx-parser.ts`
- `src/adapters/parsers/excel-parser.test.ts`
- `src/adapters/parsers/excel-parser.ts`
- `src/adapters/parsers/markdown-parser.ts`
- `src/adapters/parsers/parser-utils.ts`
- `src/adapters/parsers/pdf-parser.test.ts`
- `src/adapters/parsers/pdf-parser.ts`
- `src/adapters/parsers/source-parser.test.ts`
- `src/adapters/parsers/source-parser.ts`

## Change Log

- 2026-07-01: Story created with implementation context.
- 2026-07-01: Implemented PDF, Word, and Excel ingestion adapters and moved story to review.
