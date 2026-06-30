---
name: Grounded Folder Assistant Solution Design
status: final
created: 2026-06-30
updated: 2026-06-30
audience: development team
sources:
  - ARCHITECTURE-SPINE.md
  - ../../prds/prd-ford-training-2026-06-30/prd.md
---

# Solution Design

## Build Shape

Build the prototype as a single Next.js App Router TypeScript app. The browser owns the chat experience and session-visible history. Server routes own all Gemini, filesystem, prompt, validation, and retrieval work.

The important rule is dependency direction: UI and route handlers are adapters. They call application services. Application services depend on domain ports. Provider and filesystem details sit behind adapters.

## Runtime Flow

1. User submits a question from the chat UI.
2. `/api/agent/chat` validates the request shape and forwards it to `ChatService`.
3. `ChatService` retrieves relevant chunks from `.cache/knowledge-index/`.
4. `PromptLoader` composes prompt files in the fixed order.
5. `GeminiAdapter` calls `gemini-2.5-flash` through `@google/genai`.
6. `AnswerValidator` checks grounding, output restrictions, and reference rules.
7. One repair attempt is allowed.
8. The API returns a structured response with answer state and references.

## Suggested Modules

```text
src/domain/
  types.ts
  ports.ts
src/application/
  chat-service.ts
  retrieval-service.ts
  prompt-service.ts
  answer-validator.ts
  indexing-service.ts
src/adapters/
  gemini/gemini-adapter.ts
  filesystem/knowledge-root-adapter.ts
  parsers/pdf-parser.ts
  parsers/docx-parser.ts
  parsers/markdown-parser.ts
  parsers/excel-parser.ts
  parsers/image-descriptor.ts
  index/json-index-adapter.ts
  prompts/prompt-file-adapter.ts
```

## Core Types

```ts
type Reference = {
  fullPath: string;
  fileType: "pdf" | "docx" | "markdown" | "excel" | "image";
  workbookSheet?: string;
  page?: number;
  section?: string;
};

type AgentResponse = {
  ok: boolean;
  answer?: string;
  references: Reference[];
  unsupported?: {
    reason: "no_relevant_source" | "insufficient_grounding" | "validation_failed";
    message: string;
  };
  error?: {
    code: string;
    message: string;
  };
  diagnostics?: {
    retrievedCount?: number;
    skippedSourceCount?: number;
    promptReloaded?: boolean;
  };
};
```

## Ingestion

The first configured corpus lives in `knowledge-folders/default/`. Indexing can happen at startup, on demand, or through a builder command. The index is generated state and should not be treated as source of truth.

Parser expectations:

| File type | Adapter |
| --- | --- |
| Markdown | Direct text read |
| PDF | `pdf-parse` |
| Word | `mammoth` |
| Excel | `exceljs`, workbook and sheet metadata retained |
| Image | Gemini multimodal descriptor during ingestion |

Unreadable files are skipped with logged reasons. One bad file must not block the whole app.

## Prompt Loading

Prompt folders are part of the runtime contract:

```text
prompts/
  guard-rail/
  validation/
  workflow-instruction/
  output-restriction/
```

The app composes files in that order. Within each folder, sort filenames alphabetically for deterministic behavior. Reload can be per request for simplicity or via `chokidar` with cache invalidation.

## Error Handling

Use typed errors that the UI can render without guessing:

| Code | Meaning |
| --- | --- |
| `missing_folder` | Configured knowledge root does not exist |
| `unreadable_source` | A source file could not be read or parsed |
| `gemini_config` | Missing or invalid Gemini configuration |
| `gemini_call` | Gemini request failed |
| `prompt_load` | Prompt files are missing or unreadable |
| `validation_failed` | Answer failed validation after repair |
| `index_unavailable` | Retrieval index cannot be read or built |

## Implementation Order

1. Create the Next.js app shell and first-screen chat UI from the UX mockups.
2. Add domain types and API response envelope.
3. Add prompt folder loading and runtime status endpoint.
4. Add configured folder guard and markdown ingestion.
5. Add PDF, Word, Excel, and image ingestion.
6. Add file-backed index and retrieval.
7. Add Gemini generation.
8. Add validation and one repair attempt.
9. Add operational logging and polished error states.

## Development Checks

Use a small mixed-format corpus before broad testing. Include at least one answerable question and one unanswerable question per file type. The acceptance bar is not model elegance; it is grounded answers with visible references and cautious unsupported handling.
