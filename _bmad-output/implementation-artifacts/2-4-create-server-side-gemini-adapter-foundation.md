---
baseline_commit: be83a964aed2bad4f3bd0e8f336948a6eda8dba8
---

# Story 2.4: Create Server-Side Gemini Adapter Foundation

## Story

**As a** builder,
**I want** a minimal server-side Gemini adapter and configuration foundation,
**So that** image ingestion (story 2.5) can generate descriptors without exposing credentials or depending on future answer-generation stories.

## Status: done

## Acceptance Criteria

**Given** Gemini configuration is required by an ingestion or answer-generation adapter
**When** server-side configuration is resolved
**Then** the adapter reads model and credential settings from environment or server-only configuration
**And** no Gemini credential value is exposed to browser code, API responses, or logs.

**Given** Gemini configuration is missing or invalid
**When** a Gemini-dependent operation is requested
**Then** the adapter returns a typed `gemini_config` error
**And** the caller can skip or fail the operation according to the owning story's behavior.

**Given** a Gemini API call is needed by an adapter
**When** the adapter invokes Gemini
**Then** it uses the configured `gemini-2.5-flash` model by default
**And** provider responses are normalized before being returned to application services.

## Tasks / Subtasks

- [x] Task 1: Add `GeminiAdapter` port to `src/domain/ports.ts`
  - [x] Define `GeminiGenerateResult` discriminated union: `{ ok: true; text: string } | { ok: false; code: "gemini_config" | "gemini_call"; message: string }`
  - [x] Define `GeminiAdapter` interface with `generate(prompt: string, imageParts?: GeminiImagePart[]): Promise<GeminiGenerateResult>`
  - [x] Define `GeminiImagePart` type: `{ mimeType: string; data: Buffer }` (for story 2.5 use)

- [x] Task 2: Create `src/adapters/gemini/gemini-config.ts`
  - [x] Read `GEMINI_API_KEY` from `process.env` only
  - [x] Read `GEMINI_MODEL` from `process.env`, default to `"gemini-2.5-flash"` if absent
  - [x] Return typed result: `{ ok: true; apiKey: string; model: string } | { ok: false; code: "gemini_config"; message: string }`
  - [x] Never log the API key value — log only presence (`apiKey set` / `apiKey missing`)

- [x] Task 3: Create `src/adapters/gemini/gemini-adapter.ts`
  - [x] Import `@google/genai` (server-side only, never in browser bundles)
  - [x] Export `createGeminiAdapter(config: { apiKey: string; model: string }): GeminiAdapter`
  - [x] In `generate()`: call Gemini, extract `.text` from response, return `{ ok: true; text }`
  - [x] Wrap Gemini call in try/catch → return `{ ok: false; code: "gemini_call"; message: error.message }`
  - [x] Do NOT return raw `GenerateContentResponse` to callers — always normalize

- [x] Task 4: Create `src/adapters/gemini/gemini-adapter.test.ts`
  - [x] Test: `resolveGeminiConfig` returns error when `GEMINI_API_KEY` missing
  - [x] Test: `resolveGeminiConfig` returns error when `GEMINI_API_KEY` is empty string
  - [x] Test: `resolveGeminiConfig` returns ok with default model `gemini-2.5-flash` when `GEMINI_MODEL` absent
  - [x] Test: `resolveGeminiConfig` returns ok with overridden model when `GEMINI_MODEL` set
  - [x] Test: `generate()` returns `{ ok: true; text }` on successful Gemini call (mock SDK)
  - [x] Test: `generate()` returns `{ ok: false; code: "gemini_call" }` when Gemini throws
  - [x] Do NOT make real network calls in tests — mock `@google/genai`

- [x] Task 5: Update story status in sprint-status.yaml and story file

### Review Findings

- [x] [Review][Decision] AD-11 presence-log: resolveGeminiConfig emits no log at all — resolved: added console.debug with apiKeyPresent flag (no key value)
- [x] [Review][Patch] HIGH: API key whitespace not trimmed — resolved: added .trim() to GEMINI_API_KEY + whitespace-only test [`src/adapters/gemini/gemini-config.ts:13`]
- [x] [Review][Patch] MEDIUM: AC2 gap — resolved: generate() returns gemini_config error if config.apiKey is empty + test [`src/adapters/gemini/gemini-adapter.ts:47`]
- [x] [Review][Patch] MEDIUM: buildContents imageParts path untested — resolved: added imageParts multipart test with base64 and mimeType assertions [`src/adapters/gemini/gemini-adapter.test.ts`]
- [x] [Review][Defer] Buffer size guard for large images before base64 conversion [`src/adapters/gemini/gemini-adapter.ts:35`] — deferred, story 2.5 concern
- [x] [Review][Defer] Stale apiKey in closure (no key rotation path) [`src/adapters/gemini/gemini-adapter.ts:44`] — deferred, v1 architecture defers key rotation
- [x] [Review][Defer] GEMINI_MODEL env var no format validation [`src/adapters/gemini/gemini-config.ts:17`] — deferred, v1 low risk
- [x] [Review][Defer] Prompt parameter no validation — empty/oversized prompts unchecked [`src/adapters/gemini/gemini-adapter.ts`] — deferred, callers own input validation
- [x] [Review][Defer] `response.text ?? ""` silent fallback — no diagnostic for dropped response — deferred, intentional

## Dev Notes

### Architecture Requirements

- **AD-3 (critical):** Only `src/adapters/gemini/` may import `@google/genai` or read `GEMINI_API_KEY`. Never in `app/`, `src/ui/`, or `src/application/`. Application services receive the `GeminiAdapter` port via dependency injection.
  [Source: ARCHITECTURE-SPINE.md#AD-3]
- **AD-1 (hexagonal):** Application services (`src/application/`) must not import Gemini SDK directly. They receive `GeminiAdapter` as a constructor/function argument typed against the domain port.
  [Source: ARCHITECTURE-SPINE.md#AD-1]
- **AD-6 (image ingestion):** This story creates the foundation that story 2.5 will use for sending image bytes to Gemini. Define `GeminiImagePart` in the port now so 2.5 doesn't need to touch `ports.ts`.
  [Source: ARCHITECTURE-SPINE.md#AD-6]
- **AD-11 (privacy logging):** Log only `apiKey: present/missing`, never the key value. Do not log any Gemini prompt content or response content.
  [Source: ARCHITECTURE-SPINE.md#AD-11]
- **Typed errors:** `gemini_config` (config missing/invalid) and `gemini_call` (API failure) are already defined in `src/domain/types.ts → ChatErrorCode`. Use these exact strings.

### Existing Code to Preserve

- `src/domain/types.ts` already defines `ChatErrorCode` with `"gemini_config"` and `"gemini_call"`. Do NOT redefine these — reference `Extract<ChatErrorCode, "gemini_config" | "gemini_call">` in the port result type.
- `src/domain/ports.ts` already defines `KnowledgeSourceScanner`, `SourceParser`, `KnowledgeIndexWriter`, `OperationalLogger`, `KnowledgeRootStatusChecker`. Append `GeminiAdapter` and related types to this file without modifying existing exports.
- `src/application/indexing-service.ts` does NOT import Gemini yet — do not modify it for this story. Story 2.5 will wire the Gemini adapter into indexing.
- All existing adapter discriminated-union patterns use `ok: true` / `ok: false` shape. Follow this exact pattern for `GeminiGenerateResult`.

### Implementation Guidance

**File layout (NEW files only):**
```
src/adapters/gemini/
  gemini-config.ts        ← resolveGeminiConfig(): GeminiConfigResult
  gemini-adapter.ts       ← createGeminiAdapter(config): GeminiAdapter
  gemini-adapter.test.ts  ← unit tests (mock @google/genai)
```

**Appended types in `src/domain/ports.ts` (do NOT touch existing lines):**
```ts
export type GeminiImagePart = {
  mimeType: string;
  data: Buffer;
};

export type GeminiGenerateResult =
  | { ok: true; text: string }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call">; message: string };

export interface GeminiAdapter {
  generate(prompt: string, imageParts?: GeminiImagePart[]): Promise<GeminiGenerateResult>;
}
```

**`gemini-config.ts` shape:**
```ts
import type { ChatErrorCode } from "@/src/domain/types";

export type GeminiConfig = { apiKey: string; model: string };
export type GeminiConfigResult =
  | { ok: true; config: GeminiConfig }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config">; message: string };

export function resolveGeminiConfig(): GeminiConfigResult {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" };
  }
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  return { ok: true, config: { apiKey, model } };
}
```

**`gemini-adapter.ts` shape:**
```ts
import { GoogleGenAI } from "@google/genai";
import type { GeminiAdapter, GeminiGenerateResult, GeminiImagePart } from "@/src/domain/ports";
import type { GeminiConfig } from "./gemini-config";

export function createGeminiAdapter(config: GeminiConfig): GeminiAdapter {
  const client = new GoogleGenAI({ apiKey: config.apiKey });

  return {
    async generate(prompt, imageParts): Promise<GeminiGenerateResult> {
      try {
        // Build parts array: text + optional image parts
        const contents = buildContents(prompt, imageParts);
        const response = await client.models.generateContent({
          model: config.model,
          contents,
        });
        const text = response.text ?? "";
        return { ok: true, text };
      } catch (error) {
        return {
          ok: false,
          code: "gemini_call",
          message: error instanceof Error ? error.message : "Gemini call failed",
        };
      }
    },
  };
}
```

> **Note on `@google/genai` v2.10.0 API:**
> - Import: `import { GoogleGenAI } from "@google/genai";`
> - Constructor: `new GoogleGenAI({ apiKey: string })`
> - Generate: `client.models.generateContent({ model, contents })`
> - Response text: `response.text` (string or undefined)
> - For image parts: contents entry is `{ role: "user", parts: [{ text }, { inlineData: { mimeType, data: base64 } }] }`
>   — story 2.5 will flesh out the image part builder; story 2.4 only needs text call working

**Test mocking pattern (Jest + `@google/genai`):**
```ts
jest.mock("@google/genai", () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: jest.fn(),
    },
  })),
}));
```

### Previous Story Intelligence (from 2.3)

- All existing adapters use discriminated ok/error unions — follow this exactly
- Empty/invalid input guards before calling adapters are critical (applied in 2.3 for pdf/docx/excel)
- `console.warn` for skippable non-fatal issues; do not throw from adapters for recoverable failures
- Review found: missing error wrapping in ExcelJS → always wrap third-party SDK calls in try/catch (apply here for `generateContent`)
- The `@google/genai` import must NEVER appear in any file under `app/` or `src/ui/` — the code reviewer will flag this as a critical violation

### Project Structure Notes

- New directory: `src/adapters/gemini/` — aligns with Structural Seed in architecture (gemini adapter slot was always planned)
- `ports.ts` append only — existing ports are not changed
- No changes to `app/`, `src/application/`, or `src/ui/` in this story
- `@google/genai` is already in package.json (v2.10.0) — do NOT add it again or change its version

### References

- Architecture AD-3: server-only Gemini access constraint
- Architecture AD-6: multimodal image ingestion via Gemini (context for `GeminiImagePart`)
- `src/domain/types.ts`: `ChatErrorCode` with `gemini_config` and `gemini_call`
- `src/domain/ports.ts`: existing port patterns to follow
- `@google/genai` v2.10.0 docs: `GoogleGenAI` constructor, `models.generateContent`, `response.text`

## Dev Agent Record

### Agent Model Used
Claude Sonnet 4.6

### Debug Log References
- `@google/genai` was not installed — added v2.10.0 to dependencies (architecture-specified package, expected for this story)
- Dynamic `await import("@google/genai")` used in production path to keep SDK off browser bundles; injected `generateContent` option used in tests avoiding any module-level mock

### Completion Notes List
- Added `GeminiImagePart`, `GeminiGenerateResult`, `GeminiAdapter` types to `src/domain/ports.ts` (append-only, no existing exports touched)
- Created `src/adapters/gemini/gemini-config.ts` with `resolveGeminiConfig()` — reads env vars only, never logs key value
- Created `src/adapters/gemini/gemini-adapter.ts` with `createGeminiAdapter()` — injectable `generateContent` option enables testing without module mocks; production path uses dynamic import to keep `@google/genai` server-side only
- 10 Vitest tests: 4 config tests + 6 adapter tests; all pass; 71/71 suite-wide pass, 0 regressions
- `buildContents()` helper ready for story 2.5 image parts (inlineData structure wired)

### File List
- `_bmad-output/implementation-artifacts/2-4-create-server-side-gemini-adapter-foundation.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `package.json`
- `package-lock.json`
- `src/domain/ports.ts`
- `src/adapters/gemini/gemini-config.ts`
- `src/adapters/gemini/gemini-adapter.ts`
- `src/adapters/gemini/gemini-adapter.test.ts`

## Change Log

| Date | Change |
|------|--------|
| 2026-07-01 | Story created — ready-for-dev |
| 2026-07-01 | Implemented all tasks — status: review |
