---
name: Grounded Folder Assistant
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: hexagonal retrieval-chat architecture
scope: AI agent website with Gemini folder search prototype
status: final
created: 2026-06-30
updated: 2026-06-30
binds:
  - PRD FR-1..FR-12
  - UX Experience Spine
sources:
  - ../../prds/prd-ford-training-2026-06-30/prd.md
  - ../../ux-designs/ux-ford-training-2026-06-30/DESIGN.md
  - ../../ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md
companions:
  - SOLUTION-DESIGN.md
  - STAKEHOLDER-WALKTHROUGH.md
  - DIAGRAM-DISCUSSION.md
---

# Architecture Spine - Grounded Folder Assistant

## Design Paradigm

Hexagonal retrieval-chat architecture.

```mermaid
flowchart LR
  UI[React chat UI] --> API[Next.js server route adapters]
  API --> APP[Application services]
  APP --> PORTS[Domain ports]
  PORTS --> FS[Filesystem adapter]
  PORTS --> PARSERS[Document parser adapters]
  PORTS --> GEMINI[Gemini adapter]
  PORTS --> INDEX[File-backed index adapter]
  PORTS --> PROMPTS[Prompt file adapter]
```

Adapters may depend inward on application services and ports. Application services must not import UI components, parser packages, filesystem APIs, or Gemini SDK code directly.

## Invariants & Rules

### AD-1 - Hexagonal dependency direction

- **Binds:** all
- **Prevents:** UI, retrieval, provider, and filesystem code sharing mutable implementation details.
- **Rule:** Put chat orchestration, retrieval, validation, prompt composition, and indexing policy in application services. Put React, route handlers, filesystem, parser libraries, index storage, and Gemini calls behind adapters.

### AD-2 - Single Next.js prototype shell

- **Binds:** FR-1, FR-2, FR-3, FR-8, UX first-screen chat
- **Prevents:** frontend and backend API contracts drifting before the prototype proves value.
- **Rule:** Seed v1 as one Next.js App Router TypeScript app with React UI and server-side route handlers in the same repo. Do not split into separate services until deployment or scale pressure requires it.

### AD-3 - Server-only Gemini access

- **Binds:** FR-8, security and privacy
- **Prevents:** browser credential exposure and client-side provider coupling.
- **Rule:** Only server-side adapters may import `@google/genai` or read `GEMINI_API_KEY`. Browser code calls internal app routes only.

### AD-4 - Repo-local configured knowledge roots

- **Binds:** FR-4, FR-5, security and privacy
- **Prevents:** path traversal and accidental search outside approved folders.
- **Rule:** v1 knowledge roots are server-configured and resolve under `knowledge-folders/default/`. Every scanned or retrieved file path must be normalized and rejected unless it remains inside a configured root.

### AD-5 - File-backed index as the retrieval boundary

- **Binds:** FR-5, FR-6, FR-11, performance
- **Prevents:** request-time parser behavior, chunk metadata, and reference generation diverging across features.
- **Rule:** Retrieval reads from a file-backed JSON index under `.cache/knowledge-index/`. Index records carry `chunkId`, `sourceId`, `fullPath`, `fileType`, optional locator metadata, text excerpt or image descriptor, and timestamps.

### AD-6 - Multimodal image ingestion through Gemini

- **Binds:** FR-5
- **Prevents:** parallel OCR/image extraction stacks in the prototype.
- **Rule:** v1 converts image files into searchable descriptors by sending the image to Gemini from the ingestion adapter. Do not add a separate OCR service unless sample-corpus evaluation proves Gemini descriptors are insufficient.

### AD-7 - Deterministic prompt layer order

- **Binds:** FR-8, FR-9, FR-10, UJ-3
- **Prevents:** prompt precedence being hidden in route code or file enumeration order.
- **Rule:** Compose prompt files in this order: `guard-rail`, `validation`, `workflow-instruction`, `output-restriction`. Prompt reload may be per request or via watched cache invalidation, but the order cannot change.

### AD-8 - Validate before return with one repair

- **Binds:** FR-7, FR-10, SM-2
- **Prevents:** unsupported or uncited model output bypassing product rules.
- **Rule:** The answer pipeline is retrieve, generate, validate, optional single repair, then return. If repaired output still fails validation, return a validation failure response rather than a fabricated fallback answer.

### AD-9 - References are structured response objects

- **Binds:** FR-3, FR-11, FR-12, UX reference cards
- **Prevents:** backend and UI inventing incompatible citation shapes.
- **Rule:** API responses must include `references[]` objects. `fullPath` and `fileType` are required. `workbookSheet`, `page`, and `section` are optional. Deduplicate by `fullPath` plus locator.

### AD-10 - Session-only conversation

- **Binds:** FR-2, UX state patterns
- **Prevents:** accidental persistence, user identity assumptions, and later auth coupling.
- **Rule:** Store visible conversation history in browser session state only. Server requests are stateless except for the provided recent messages, shared prompt cache, and shared retrieval index.

### AD-11 - Privacy-limited operational logging

- **Binds:** observability, reliability, security and privacy
- **Prevents:** debugging logs becoming document-content retention.
- **Rule:** Logs include scan counts, skipped file paths with reasons, retrieval result counts, model failures, prompt load failures, validation failures, and runtime errors. Full extracted document content may only be logged behind an explicit debug flag.

### AD-12 - Local/internal Node runtime first

- **Binds:** deployment, environments, FR-4
- **Prevents:** implementation assuming stateless serverless hosting that cannot read local folders.
- **Rule:** MVP targets a local or internal Node.js server with filesystem access. Cloud/serverless deployment is deferred until folder access, credential handling, and indexing semantics are redesigned for that environment.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Entity names | Use `KnowledgeRoot`, `KnowledgeSource`, `SourceChunk`, `PromptLayer`, `AgentAnswer`, `Reference`, and `UnsupportedAnswer` across code and docs. |
| API envelope | Return `{ ok, answer, references, unsupported, error, diagnostics }`; never return raw provider responses to the browser. |
| Paths | Store and display full normalized absolute source paths for references; store config paths as repo-relative where possible. |
| Errors | User-visible errors are typed: `missing_folder`, `unreadable_source`, `gemini_config`, `gemini_call`, `prompt_load`, `validation_failed`, `index_unavailable`. |
| Config | Use environment variables for secrets and runtime toggles; use repo files for prompts and sample corpus. |
| Mutations | Only indexing and prompt-cache refresh mutate shared server state in v1. Chat requests do not mutate conversation storage. |
| Accessibility | Preserve UX floor: keyboard navigation, `aria-live` for loading, text labels for unsupported/error states, copyable reference paths. |

## Stack

| Name | Version |
| --- | --- |
| Node.js | 24.15.0 |
| Next.js | 16.2.9 |
| React | 19.2.7 |
| TypeScript | 6.0.3 |
| Tailwind CSS | 4.3.2 |
| Google GenAI SDK for JavaScript (`@google/genai`) | 2.10.0 |
| Gemini model | `gemini-2.5-flash` |
| `pdf-parse` | 2.4.5 |
| `mammoth` | 1.12.0 |
| `exceljs` | 4.4.0 |
| `chokidar` | 5.0.0 |

## Structural Seed

```text
ford-training/
  app/                         # Next.js App Router UI and route handlers
    api/agent/chat/route.ts     # chat request adapter
    api/agent/status/route.ts   # runtime status adapter
    page.tsx                    # first-screen chat surface
  src/
    application/                # chat, retrieval, prompt, validation orchestration
    domain/                     # shared types and ports
    adapters/
      gemini/                   # @google/genai calls
      filesystem/               # configured root scanning and path guards
      parsers/                  # pdf, docx, markdown, excel, image descriptors
      index/                    # file-backed JSON index
      prompts/                  # prompt loading and reload cache
    ui/                         # reusable React components
  prompts/
    guard-rail/
    validation/
    workflow-instruction/
    output-restriction/
  knowledge-folders/
    default/                    # first configured v1 corpus
  .cache/
    knowledge-index/            # generated, not source of truth
```

```mermaid
sequenceDiagram
  participant User
  participant UI as Chat UI
  participant API as /api/agent/chat
  participant App as ChatService
  participant Index as RetrievalIndex
  participant Prompts as PromptLoader
  participant Gemini
  participant Validator

  User->>UI: submit question
  UI->>API: question + recent session messages
  API->>App: create answer
  App->>Index: retrieve relevant chunks
  Index-->>App: chunks + reference metadata
  App->>Prompts: load ordered prompt layers
  Prompts-->>App: composed instructions
  App->>Gemini: generate grounded answer or unsupported answer
  Gemini-->>App: draft answer
  App->>Validator: validate answer and references
  alt valid
    Validator-->>App: pass
  else invalid once
    App->>Gemini: repair using validation failures
    Gemini-->>App: repaired draft
    App->>Validator: validate repaired draft
  end
  App-->>API: structured response
  API-->>UI: answer, references, diagnostics
  UI-->>User: answer with reference cards
```

```mermaid
erDiagram
  KNOWLEDGE_ROOT ||--o{ KNOWLEDGE_SOURCE : contains
  KNOWLEDGE_SOURCE ||--o{ SOURCE_CHUNK : indexed_as
  SOURCE_CHUNK }o--o{ REFERENCE : supports
  PROMPT_LAYER ||--o{ PROMPT_FILE : contains
  CHAT_REQUEST ||--o{ REFERENCE : returns
```

## Capability To Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| FR-1 Open chat access | `app/page.tsx`, UI components | AD-2, AD-10 |
| FR-2 Question submission | chat UI, `/api/agent/chat`, `ChatService` | AD-1, AD-2, AD-10 |
| FR-3 Answer display | UI answer and reference components | AD-9, UX conventions |
| FR-4 Configured folder scope | filesystem adapter, config module | AD-4, AD-12 |
| FR-5 Supported ingestion | parser adapters, Gemini image descriptor adapter | AD-5, AD-6 |
| FR-6 Relevant retrieval | `RetrievalService`, index adapter | AD-5 |
| FR-7 Insufficient-source handling | `ChatService`, validator | AD-8 |
| FR-8 Gemini configuration | Gemini adapter, env config | AD-3 |
| FR-9 Prompt loading | prompt adapter, prompt cache | AD-7 |
| FR-10 Response validation | validator and repair pipeline | AD-8 |
| FR-11 File-level references | domain `Reference`, API envelope, UI cards | AD-9 |
| FR-12 Multiple references | retrieval response, dedupe utility, UI cards | AD-9 |

## Deferred

| Decision | Revisit when |
| --- | --- |
| Streaming answers | Prototype users confirm loading state is not enough or requests regularly exceed the interactive target. |
| Production hosting | The team chooses a non-local deployment environment and defines how knowledge folders are mounted or uploaded. |
| Authentication and permissions | The prototype moves beyond equal internal access. |
| Fine-grained citations | Users need page, cell, or paragraph precision for trust beyond file-level references. |
| Separate OCR or document intelligence service | Sample image/PDF evaluation shows Gemini/image descriptors or basic parsers miss required information. |
| Vector database | Corpus size or latency exceeds what file-backed indexing can handle. |
| Admin UI for prompts/folders | Builders need non-code editing workflows. |
| Maximum corpus size | First test corpus is available for measurement. |
