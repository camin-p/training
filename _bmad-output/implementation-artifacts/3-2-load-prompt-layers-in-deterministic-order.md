# Story 3.2: Load Prompt Layers in Deterministic Order

Status: done

baseline_commit: b94217f

## Story

As a builder,
I want the agent to load prompt instructions from separate prompt folders,
so that guard rails, validation, workflow, and output shape can be changed independently.

## Acceptance Criteria

**AC1 — Deterministic layer order and alphabetical file sort within each layer**

**Given** prompt files exist in `prompts/guard-rail/`, `prompts/validation/`, `prompts/workflow-instruction/`, and `prompts/output-restriction/`
**When** a chat request is processed
**Then** the backend composes prompt layers in that fixed folder order
**And** files inside each folder are sorted and applied alphabetically.

**AC2 — Per-request reload without server restart**

**Given** a prompt file changes
**When** a later chat request is processed
**Then** the updated prompt content is used without requiring a server restart
**And** the `promptReloaded` diagnostic field is `true` when the composed content differs from the previous request.

**AC3 — Typed error on missing or unreadable prompt folder**

**Given** a required prompt folder cannot be read
**When** prompt composition runs
**Then** the backend returns `{ ok: false, code: "prompt_load" }`
**And** the `message` field names the failing folder so the UI can show a clear runtime error.

## Tasks / Subtasks

- [x] **Task 1: Add `PromptLoader` port** (`src/domain/ports.ts`) (AC: 1, 2, 3)
  - [x] Add `PromptLoader` type with `load(): Promise<string>` returning the fully composed prompt
  - [x] Export alongside existing ports — do NOT remove or modify any existing port

- [x] **Task 2: Implement `prompt-file-adapter`** (`src/adapters/prompts/prompt-file-adapter.ts`) (AC: 1, 2)
  - [x] `createPromptFileAdapter(promptsDir?: string)` factory — default path `<cwd>/prompts`
  - [x] Layer order MUST be: `guard-rail` → `validation` → `workflow-instruction` → `output-restriction`
  - [x] Within each folder, read files sorted alphabetically by filename
  - [x] Skip `.gitkeep` and any file that is not `.md` or `.txt`
  - [x] Concatenate layer contents with `\n\n` separator between files; join layers with `\n\n` separator
  - [x] If a required folder does not exist or cannot be read, throw an `Error` naming the folder (e.g. `"Cannot read prompt folder: guard-rail"`) — `prompt-service.ts` catches and maps to `prompt_load`
  - [x] **AD-1**: this is a filesystem adapter — it MUST import `fs/promises` and `path`. Do NOT import `fs` in `prompt-service.ts`.
  - [x] **AD-12**: use `fs.readdir` + `fs.readFile` from Node built-ins only — no extra libraries

- [x] **Task 3: Write tests for `prompt-file-adapter`** (`src/adapters/prompts/prompt-file-adapter.test.ts`) (AC: 1, 2, 3)
  - [x] Test: reads files from all four folders in correct layer order
  - [x] Test: files within each folder are sorted alphabetically
  - [x] Test: `.gitkeep` files are skipped (not included in output)
  - [x] Test: only `.md` and `.txt` files included; other extensions skipped
  - [x] Test: empty folder produces empty string for that layer (not an error)
  - [x] Test: throws when a required folder does not exist
  - [x] Use a real temp directory (via `fs.mkdtemp`) or `vitest` in-memory fixtures — no mocking of `fs`

- [x] **Task 4: Implement `loadPromptLayers` application service** (`src/application/prompt-service.ts`) (AC: 1, 2, 3)
  - [x] `loadPromptLayers(options: LoadPromptsOptions): Promise<LoadPromptsResult>`
  - [x] `LoadPromptsOptions` = `{ loader: PromptLoader; logger?: OperationalLogger; previousComposed?: string }`
  - [x] `LoadPromptsResult` = `{ ok: true; composedPrompt: string; reloaded: boolean } | { ok: false; code: "prompt_load"; message: string }`
  - [x] Call `loader.load()`, catch any error → return `{ ok: false, code: "prompt_load", message: error.message }`
  - [x] Set `reloaded: composedPrompt !== previousComposed` (caller owns the previous value cache)
  - [x] Log `prompt_load_complete` info event with `{ layerCount: number; reloaded: boolean }` — no content in logs (AD-11)
  - [x] **AD-1**: no `fs`, no `path`, no filesystem calls — application service only uses `PromptLoader` port and `OperationalLogger` port

- [x] **Task 5: Write tests for `prompt-service`** (`src/application/prompt-service.test.ts`) (AC: 1, 2, 3)
  - [x] Test: returns `ok: true` with composedPrompt when loader succeeds
  - [x] Test: `reloaded: true` when composedPrompt differs from previousComposed
  - [x] Test: `reloaded: false` when composedPrompt equals previousComposed
  - [x] Test: `reloaded: true` when previousComposed is undefined (first call)
  - [x] Test: returns `{ ok: false, code: "prompt_load" }` when loader throws
  - [x] Test: logs `prompt_load_complete` with correct fields
  - [x] Use inline stub loader (`{ load: async () => "prompt content" }`) — mirror retrieval-service test pattern
  - [x] Verify all existing tests still pass (run `npm test` or `npx vitest run`)

### Review Findings

- [x] [Review][Patch] `layerCount` logged as binary 0/1 not actual layer count [`src/application/prompt-service.ts:28`]
- [x] [Review][Patch] `readdir` catch discards original error — no `{ cause }` chain [`src/adapters/prompts/prompt-file-adapter.ts:20`]
- [x] [Review][Patch] `fs.readFile` failure throws uncontextualized — folder/file name lost [`src/adapters/prompts/prompt-file-adapter.ts:30`]
- [x] [Review][Patch] Missing test: `fs.readFile` failure on individual file [`src/adapters/prompts/prompt-file-adapter.test.ts`]
- [x] [Review][Defer] Non-Error fallback `"prompt load failed"` loses folder name [`src/application/prompt-service.ts:21`] — deferred, Node.js fs always throws Error; unreachable path in practice
- [x] [Review][Defer] No symlink/path validation in prompt adapter [`src/adapters/prompts/prompt-file-adapter.ts:25-31`] — deferred, prototype; prompts dir is dev-controlled, not user input

## Dev Notes

### Architecture Constraints (MUST NOT violate)

- **AD-1 hexagonal direction**: `prompt-service.ts` is an application service — MUST NOT import `fs`, `path`, or any filesystem API. It depends ONLY on `@/src/domain/ports` and `@/src/domain/types`.
- **AD-7 deterministic layer order**: Order is FIXED: `guard-rail` → `validation` → `workflow-instruction` → `output-restriction`. This order cannot be changed, overridden, or made configurable.
- **AD-11 privacy-limited logs**: Log only `layerCount` and `reloaded`. Never log file contents or prompt text.
- **AD-12 local Node runtime first**: Use `fs/promises` (built-in). Do NOT install chokidar, glob, or any watcher/filesystem library for this story.

### Port Shape to Add to `src/domain/ports.ts`

```ts
export type PromptLoader = {
  load(): Promise<string>;
};
```

Add after `GeminiAdapter`. Import nothing extra — `PromptLoader` has no type deps.

### `prompt-file-adapter.ts` Shape

```ts
import { readdir, readFile } from "fs/promises";
import path from "path";

const LAYER_ORDER = ["guard-rail", "validation", "workflow-instruction", "output-restriction"] as const;
const ALLOWED_EXTENSIONS = new Set([".md", ".txt"]);

export function createPromptFileAdapter(promptsDir?: string): PromptLoader {
  const dir = promptsDir ?? path.join(process.cwd(), "prompts");
  return {
    async load(): Promise<string> {
      const layers: string[] = [];
      for (const layer of LAYER_ORDER) {
        const layerDir = path.join(dir, layer);
        let entries: string[];
        try {
          entries = await readdir(layerDir);
        } catch {
          throw new Error(`Cannot read prompt folder: ${layer}`);
        }
        const files = entries
          .filter(f => ALLOWED_EXTENSIONS.has(path.extname(f).toLowerCase()))
          .sort();
        const contents: string[] = [];
        for (const file of files) {
          contents.push(await readFile(path.join(layerDir, file), "utf-8"));
        }
        if (contents.length > 0) layers.push(contents.join("\n\n"));
      }
      return layers.join("\n\n");
    }
  };
}
```

### `prompt-service.ts` Shape

```ts
import type { OperationalLogger, PromptLoader } from "@/src/domain/ports";

export type LoadPromptsOptions = {
  loader: PromptLoader;
  logger?: OperationalLogger;
  previousComposed?: string;
};

export type LoadPromptsResult =
  | { ok: true; composedPrompt: string; reloaded: boolean }
  | { ok: false; code: "prompt_load"; message: string };

export async function loadPromptLayers(options: LoadPromptsOptions): Promise<LoadPromptsResult> {
  // ...
}
```

### Test Helper Pattern (mirror retrieval-service.test.ts)

```ts
function loaderFor(content: string): PromptLoader {
  return { load: async () => content };
}

function failingLoader(message = "Cannot read prompt folder: guard-rail"): PromptLoader {
  return { load: async () => { throw new Error(message); } };
}
```

Use same `loggerFor()` pattern from `indexing-service.test.ts` (stub both `warn` and `info`).

### Files to Modify (UPDATE — read before touching)

| File | Change |
|------|--------|
| `src/domain/ports.ts` | Add `PromptLoader` port after `GeminiAdapter` — no other changes |

### Files to Create (NEW)

| File | Purpose |
|------|---------|
| `src/adapters/prompts/prompt-file-adapter.ts` | Filesystem adapter reading prompt files |
| `src/adapters/prompts/prompt-file-adapter.test.ts` | Adapter unit tests (real fs or temp dir) |
| `src/application/prompt-service.ts` | Application service composing prompt layers |
| `src/application/prompt-service.test.ts` | Service unit tests (stub loader) |

### Test Framework

- Vitest (same as all existing tests)
- Adapter tests may use `os.tmpdir()` + `fs.mkdtemp` to write real temp files; clean up in `afterEach`
- No mocking of `fs` module — use real files for the adapter, stubs for the service

### Prompts Folder State (already exists)

All four required folders exist with `.gitkeep` placeholders:
- `prompts/guard-rail/.gitkeep`
- `prompts/validation/.gitkeep`
- `prompts/workflow-instruction/.gitkeep`
- `prompts/output-restriction/.gitkeep`

The adapter MUST skip `.gitkeep` files. Empty folders (no `.md`/`.txt` files) are NOT an error — they produce an empty layer that is omitted from the composed output. Only a missing/unreadable folder itself is an error.

### Previous Story Intelligence (from 3.1)

- Retrieval service was standalone — did NOT wire into routes (story 3.3 does wiring). Same rule applies here.
- Do NOT create `chat-service.ts` or wire `loadPromptLayers` into any route — that is story 3.3's scope.
- Factory pattern: `createPromptFileAdapter(dir?)` with optional dir override, exactly like `createJsonIndexReader(indexDirectory?)`.
- Discriminated union result: `{ ok: true; ... } | { ok: false; code: "..."; message: string }` — exact same pattern as `RetrieveResult`.
- The `prompt_load` error code already exists in `ChatErrorCode` in `src/domain/types.ts`. Do NOT add it again.
- The `promptReloaded` field already exists in `AgentResponse.diagnostics` in `src/domain/types.ts`. Do NOT add it again.

### Caller Owns the Cache (important design note)

The `previousComposed` parameter enables the `reloaded` diagnostic. The caller (future ChatService in story 3.3) is responsible for tracking the previous value across requests. The `prompt-service.ts` function itself is stateless — no module-level cache.

This keeps the service pure and testable without mocking module state.

### Project Structure Notes

```
src/
  domain/
    ports.ts          ← UPDATE: add PromptLoader port
    types.ts          ← READ ONLY: ChatErrorCode includes "prompt_load"; AgentResponse has promptReloaded
  adapters/
    prompts/          ← NEW directory
      prompt-file-adapter.ts
      prompt-file-adapter.test.ts
  application/
    prompt-service.ts          ← NEW
    prompt-service.test.ts     ← NEW
    retrieval-service.ts       ← READ ONLY: pattern reference
    indexing-service.test.ts   ← READ ONLY: loggerFor() helper pattern
prompts/
  guard-rail/         ← exists, has .gitkeep
  validation/         ← exists, has .gitkeep
  workflow-instruction/  ← exists, has .gitkeep
  output-restriction/    ← exists, has .gitkeep
```

### References

- [Architecture AD-7: Deterministic prompt layer order](..//planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-7)
- [Architecture AD-1: Hexagonal dependency direction](..//planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1)
- [Architecture AD-11: Privacy-limited logging](..//planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-11)
- [Solution Design: Prompt Loading section](..//planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md#Prompt-Loading)
- [Source: `src/domain/ports.ts`] — existing ports to extend
- [Source: `src/domain/types.ts`] — `ChatErrorCode`, `AgentResponse.diagnostics.promptReloaded`
- [Source: `src/adapters/index/json-index-reader.ts`] — factory pattern to mirror
- [Source: `src/application/retrieval-service.ts`] — discriminated union + logger pattern to mirror
- [Source: `src/application/indexing-service.test.ts`] — `loggerFor()` helper to reuse

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6 (dev-story)

### Debug Log References

n/a

### Completion Notes List

- Story context created from exhaustive analysis of epics, architecture spine, solution design, domain types, ports, and retrieval-service implementation from story 3.1.
- Prompts folder already scaffolded with `.gitkeep` files — adapter skips them via ALLOWED_EXTENSIONS filter.
- `prompt_load` error code and `promptReloaded` diagnostic already in types.ts — no type changes needed beyond adding the `PromptLoader` port to ports.ts.
- Per-request reload strategy chosen (no chokidar) — simplest prototype approach; caller owns previousComposed cache for reloaded diagnostic.
- `prompt-service.ts` is stateless (pure function) — no module-level cache.
- 116/116 tests pass, 19 test files, zero regressions.
- 8 new tests in prompt-file-adapter.test.ts (real tmp dir, beforeEach/afterEach cleanup).
- 7 new tests in prompt-service.test.ts (stub loader/logger pattern).

### File List

- `src/domain/ports.ts` (modified — added `PromptLoader` port)
- `src/adapters/prompts/prompt-file-adapter.ts` (new)
- `src/adapters/prompts/prompt-file-adapter.test.ts` (new)
- `src/application/prompt-service.ts` (new)
- `src/application/prompt-service.test.ts` (new)
