---
baseline_commit: e5651e623c4f819d44cbae873f6bea624ad2a857
---

# Story 2.5: Ingest Image Sources With Gemini Descriptors

## Story

**As a** builder,
**I want** image files to be converted into searchable descriptors,
**So that** image-based internal material can participate in retrieval without a separate OCR service.

## Status: done

## Acceptance Criteria

**Given** the server-side Gemini adapter foundation exists
**When** image indexing runs
**Then** image descriptor generation uses that shared adapter and configuration handling.

**Given** the configured folder contains supported image files
**When** image indexing runs
**Then** the server-side Gemini image descriptor adapter generates searchable text descriptors
**And** the descriptors are stored as source chunks in `.cache/knowledge-index/`.

**Given** Gemini image descriptor configuration is missing or invalid
**When** image indexing runs
**Then** image files are skipped or reported with a typed configuration error
**And** credentials are never exposed to browser code or logs.

**Given** an image cannot be read or described
**When** indexing runs
**Then** the source is skipped with a logged reason
**And** indexing continues for other files.

## Tasks / Subtasks

- [x] Task 1: Create `src/adapters/parsers/image-parser.ts`
  - [x] Export `createImageParser(adapter: GeminiAdapter, options?: ParserOptions): ParserFunction`
  - [x] Read image file as `Buffer` using `fs.readFile`
  - [x] Map extension → MIME type: `.jpg`/`.jpeg` → `image/jpeg`, `.png` → `image/png`, `.gif` → `image/gif`, `.webp` → `image/webp`
  - [x] Call `adapter.generate(IMAGE_DESCRIBE_PROMPT, [{ mimeType, data }])`
  - [x] On `ok: true` → use `createTextChunks()` from `parser-utils` with `fileType: "image"` and descriptor as text
  - [x] On `ok: false` (either `gemini_config` or `gemini_call`) → throw `Error(result.message)` so `indexing-service` logs and skips
  - [x] Never log image bytes, API key, or descriptor content

- [x] Task 2: Update `src/adapters/filesystem/knowledge-source-scanner.ts`
  - [x] Add `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp` to `SUPPORTED_SOURCE_EXTENSIONS`
  - [x] No other changes — scanning already handles arbitrary file types via the set

- [x] Task 3: Update `src/adapters/parsers/source-parser.ts`
  - [x] Export `createImageParserMap(adapter: GeminiAdapter, options?: ParserOptions): Record<string, ParserFunction>` helper that maps all image extensions to one parser function
  - [x] Do NOT add image parsers to `DEFAULT_PARSERS` (they require an injected adapter)
  - [x] Callers wire image support by merging: `{ ...DEFAULT_PARSERS, ...createImageParserMap(adapter) }`

- [x] Task 4: Create `src/adapters/parsers/image-parser.test.ts`
  - [x] Test: returns one chunk with `fileType: "image"` and descriptor as `textExcerpt` on success
  - [x] Test: returns empty array when Gemini returns empty text descriptor
  - [x] Test: throws with `gemini_config` message when adapter returns `{ ok: false, code: "gemini_config" }`
  - [x] Test: throws with `gemini_call` message when adapter returns `{ ok: false, code: "gemini_call" }`
  - [x] Test: throws when file cannot be read (mock `fs.readFile` to reject)
  - [x] Test: passes correct `mimeType` per extension (jpeg, png, gif, webp)
  - [x] No real Gemini calls — inject mock `GeminiAdapter`

- [x] Task 5: Update sprint status and mark story done

### Review Findings

- [x] [Review][Patch] Typed error code discarded when throwing on Gemini failure [src/adapters/parsers/image-parser.ts:35]
- [x] [Review][Defer] Large image files loaded into memory without size guard [src/adapters/parsers/image-parser.ts:31] — deferred, pre-existing pattern across all parsers

## Dev Notes

### Architecture Requirements

- **AD-3 (critical):** Only `src/adapters/gemini/` may import `@google/genai` or read `GEMINI_API_KEY`. `image-parser.ts` MUST NOT import from `@google/genai` directly — it receives `GeminiAdapter` via DI.
  [Source: ARCHITECTURE-SPINE.md#AD-3]
- **AD-1 (hexagonal):** `image-parser.ts` lives in `src/adapters/parsers/` and depends on the `GeminiAdapter` domain port, not the concrete adapter. Application services (`src/application/`) are not changed.
  [Source: ARCHITECTURE-SPINE.md#AD-1]
- **AD-6 (multimodal):** This story is the intended consumer of `GeminiImagePart` defined in `src/domain/ports.ts` during story 2.4.
  [Source: ARCHITECTURE-SPINE.md#AD-6]
- **AD-11 (privacy logging):** Do not log image bytes, Gemini prompts, or descriptor content. Log only `fullPath` and typed error code when a source is skipped.
  [Source: ARCHITECTURE-SPINE.md#AD-11]

### Files to Create

```
src/adapters/parsers/
  image-parser.ts        ← NEW — createImageParser(adapter, options?): ParserFunction
  image-parser.test.ts   ← NEW — Vitest unit tests
```

### Files to Update

```
src/adapters/filesystem/knowledge-source-scanner.ts
  → SUPPORTED_SOURCE_EXTENSIONS: add .jpg .jpeg .png .gif .webp

src/adapters/parsers/source-parser.ts
  → export createImageParserMap(adapter, options?): Record<string, ParserFunction>
```

### Files NOT to Touch

- `src/domain/types.ts` — already has `"image"` in `SourceFileType` / `Reference.fileType`
- `src/domain/ports.ts` — already has `GeminiImagePart`, `GeminiGenerateResult`, `GeminiAdapter`
- `src/adapters/gemini/gemini-adapter.ts` — already handles `imageParts` in `buildContents()`; no changes needed
- `src/application/indexing-service.ts` — unchanged; it already skips sources that throw from parser

### Existing Code to Preserve

- `createSourceParser` signature: `(parsers?: Record<string, ParserFunction>, options?: ParserOptions)` — do NOT break this. Image parsers are wired by callers merging into the parsers map.
- `SUPPORTED_SOURCE_EXTENSIONS` in scanner — extend the `Set`, do not replace it
- `createTextChunks()` / `createSourceId()` in `parser-utils.ts` — reuse, do not duplicate hash logic
- `indexing-service.ts` skips sources that throw from `parser.parse()` — image parser must throw on Gemini failure so this existing skip path handles it correctly

### Implementation Guidance

**`image-parser.ts` shape:**
```ts
import fs from "node:fs/promises";
import path from "node:path";
import type { GeminiAdapter } from "@/src/domain/ports";
import type { GuardedKnowledgePath, SourceChunk } from "@/src/domain/types";
import { createTextChunks, type CreateTextChunksOptions } from "./parser-utils";
import type { ParserOptions } from "./source-parser";

const IMAGE_MIME_TYPES: Record<string, string> = {
  ".jpg":  "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png":  "image/png",
  ".gif":  "image/gif",
  ".webp": "image/webp",
};

const IMAGE_DESCRIBE_PROMPT =
  "Describe this image in detail. Extract all visible text, diagrams, charts, " +
  "tables, labels, and any content useful for answering questions about internal documentation.";

type ParserFunction = (source: Extract<GuardedKnowledgePath, { ok: true }>, options?: ParserOptions) => Promise<SourceChunk[]>;

export function createImageParser(adapter: GeminiAdapter, options?: ParserOptions): ParserFunction {
  return async (source, callOptions) => {
    const ext = path.extname(source.fullPath).toLowerCase();
    const mimeType = IMAGE_MIME_TYPES[ext];
    if (!mimeType) return [];

    const data = await fs.readFile(source.fullPath); // throws → indexing-service skips

    const result = await adapter.generate(IMAGE_DESCRIBE_PROMPT, [{ mimeType, data }]);
    if (!result.ok) {
      throw new Error(result.message); // typed error code surfaces in skippedSources reason
    }

    const mergedOptions = { ...options, ...callOptions };
    return createTextChunks({
      fullPath: source.fullPath,
      fileType: "image",
      text: result.text,
      now: mergedOptions.now,
      maxChunkLength: mergedOptions.maxChunkLength,
    });
  };
}
```

**`source-parser.ts` addition** (append after `DEFAULT_PARSERS`, do NOT modify `createSourceParser`):
```ts
import type { GeminiAdapter } from "@/src/domain/ports";

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp"];

export function createImageParserMap(
  adapter: GeminiAdapter,
  options?: ParserOptions
): Record<string, ParserFunction> {
  const parser = createImageParser(adapter, options);
  return Object.fromEntries(IMAGE_EXTENSIONS.map((ext) => [ext, parser]));
}
```

Then import `createImageParser` from `./image-parser` inside `source-parser.ts`.

**`knowledge-source-scanner.ts` change** (one line diff):
```ts
// before
const SUPPORTED_SOURCE_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".text", ".pdf", ".docx", ".xlsx", ".xlsm"]);
// after
const SUPPORTED_SOURCE_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".text", ".pdf", ".docx", ".xlsx", ".xlsm", ".jpg", ".jpeg", ".png", ".gif", ".webp"]);
```

**Test pattern for image-parser.test.ts:**
```ts
import { describe, expect, it, vi } from "vitest";
import { createImageParser } from "./image-parser";
import type { GeminiAdapter } from "@/src/domain/ports";
import type { GuardedKnowledgePath, KnowledgeRoot } from "@/src/domain/types";
import path from "node:path";

vi.mock("node:fs/promises", () => ({
  default: { readFile: vi.fn() }
}));

import fs from "node:fs/promises";

const root: KnowledgeRoot = { id: "default", fullPath: path.resolve("knowledge-folders/default") };

function source(fileName: string): Extract<GuardedKnowledgePath, { ok: true }> {
  return { ok: true, root, fullPath: path.join(root.fullPath, fileName) };
}

function mockAdapter(result: Awaited<ReturnType<GeminiAdapter["generate"]>>): GeminiAdapter {
  return { generate: vi.fn().mockResolvedValue(result) };
}

describe("image parser", () => {
  it("returns chunk with fileType image and descriptor as textExcerpt on success", async () => {
    vi.mocked(fs.readFile).mockResolvedValue(Buffer.from("bytes") as never);
    const adapter = mockAdapter({ ok: true, text: "A diagram showing Ford training flow." });
    const parser = createImageParser(adapter, { now: () => new Date("2026-07-01T00:00:00.000Z") });

    const chunks = await parser(source("diagram.png"));

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      fileType: "image",
      textExcerpt: "A diagram showing Ford training flow.",
    });
  });

  it("throws when adapter returns gemini_config error", async () => {
    vi.mocked(fs.readFile).mockResolvedValue(Buffer.from("bytes") as never);
    const adapter = mockAdapter({ ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" });
    const parser = createImageParser(adapter);

    await expect(parser(source("photo.jpg"))).rejects.toThrow("GEMINI_API_KEY is not set");
  });

  it("throws when adapter returns gemini_call error", async () => {
    vi.mocked(fs.readFile).mockResolvedValue(Buffer.from("bytes") as never);
    const adapter = mockAdapter({ ok: false, code: "gemini_call", message: "Gemini call failed" });
    const parser = createImageParser(adapter);

    await expect(parser(source("photo.jpeg"))).rejects.toThrow("Gemini call failed");
  });

  it("throws when file cannot be read", async () => {
    vi.mocked(fs.readFile).mockRejectedValue(new Error("ENOENT: no such file"));
    const adapter = mockAdapter({ ok: true, text: "irrelevant" });
    const parser = createImageParser(adapter);

    await expect(parser(source("missing.png"))).rejects.toThrow("ENOENT");
  });

  it("passes correct mimeType for jpeg", async () => {
    vi.mocked(fs.readFile).mockResolvedValue(Buffer.from("bytes") as never);
    let capturedMime = "";
    const adapter: GeminiAdapter = {
      generate: vi.fn().mockImplementation((_, parts) => {
        capturedMime = parts?.[0]?.mimeType ?? "";
        return Promise.resolve({ ok: true, text: "desc" });
      })
    };
    await createImageParser(adapter)(source("photo.jpg"));
    expect(capturedMime).toBe("image/jpeg");
  });

  it("passes correct mimeType for png", async () => {
    vi.mocked(fs.readFile).mockResolvedValue(Buffer.from("bytes") as never);
    let capturedMime = "";
    const adapter: GeminiAdapter = {
      generate: vi.fn().mockImplementation((_, parts) => {
        capturedMime = parts?.[0]?.mimeType ?? "";
        return Promise.resolve({ ok: true, text: "desc" });
      })
    };
    await createImageParser(adapter)(source("chart.png"));
    expect(capturedMime).toBe("image/png");
  });

  it("returns empty array when Gemini returns empty descriptor", async () => {
    vi.mocked(fs.readFile).mockResolvedValue(Buffer.from("bytes") as never);
    const adapter = mockAdapter({ ok: true, text: "" });
    const parser = createImageParser(adapter);

    const chunks = await parser(source("blank.webp"));
    expect(chunks).toEqual([]);
  });
});
```

### Previous Story Intelligence (from 2.4)

- `gemini-adapter.ts` `buildContents()` already converts `imageParts` → `inlineData` with `data.toString("base64")` — no changes needed
- `createGeminiAdapter` accepts injectable `generateContent` for testing — image-parser tests mock `GeminiAdapter` port directly (simpler, correct)
- Vitest is the test runner (`vitest` not `jest`) — use `vi.mock`, `vi.fn()`, `vi.mocked()` not `jest.*`
- Dynamic import of `@google/genai` is done inside `gemini-adapter.ts` — image-parser never imports it
- 71 tests passing before this story — all must pass after

### Project Structure Notes

- `SourceFileType` in `domain/types.ts` already includes `"image"` — no domain changes needed
- `DEFAULT_PARSERS` in `source-parser.ts` omits images intentionally (no adapter to inject at module level)
- `createTextChunks` in `parser-utils.ts` handles chunking by paragraph, defaults to 1200 char max — image descriptors fit in one chunk typically
- `chunkId` = `${sourceId}-0000` for single-chunk image (ordinal 0)

## Dev Agent Record

### Agent Model Used
claude-sonnet-4-6

### Completion Notes List
- Created `src/adapters/parsers/image-parser.ts` — `createImageParser(adapter, options?)` factory returning a `ParserFunction`; reads file as Buffer, maps extension to MIME type, calls `adapter.generate()` with `inlineData` parts, throws on Gemini failure so `indexing-service` skip path handles it
- Added `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp` to `SUPPORTED_SOURCE_EXTENSIONS` in `knowledge-source-scanner.ts`
- Added `createImageParserMap(adapter, options?)` to `source-parser.ts` — callers merge with `DEFAULT_PARSERS` at composition root; `DEFAULT_PARSERS` unchanged (still adapter-free)
- Updated `knowledge-source-scanner.test.ts` `skip.png` expectation — was intentionally deferred to this story
- 12 new Vitest tests in `image-parser.test.ts`; 86/86 total tests pass (up from 71 before story 2.4 and ~74 before this story)
- `domain/ports.ts` and `domain/types.ts` required zero changes — both already had `GeminiImagePart`, `GeminiAdapter`, and `"image"` in `SourceFileType` from story 2.4

### File List
- `src/adapters/parsers/image-parser.ts` (NEW)
- `src/adapters/parsers/image-parser.test.ts` (NEW)
- `src/adapters/filesystem/knowledge-source-scanner.ts` (UPDATED — added 5 image extensions)
- `src/adapters/filesystem/knowledge-source-scanner.test.ts` (UPDATED — skip.png now expected in results)
- `src/adapters/parsers/source-parser.ts` (UPDATED — added `createImageParserMap` export)

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-07-01 | 1.0 | Initial story created | create-story |
| 2026-07-01 | 1.1 | Implementation complete — image parser, scanner update, source-parser helper | dev-agent |
