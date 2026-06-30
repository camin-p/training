---
name: Grounded Folder Assistant Diagram Discussion Pack
status: final
created: 2026-06-30
updated: 2026-06-30
audience: architecture and implementation discussion
sources:
  - ARCHITECTURE-SPINE.md
---

# Diagram Discussion Pack

## 1. System Context

```mermaid
flowchart TB
  User[Internal user] --> Chat[Grounded Folder Assistant web chat]
  Builder[Builder] --> Prompts[Prompt files]
  Builder --> Folder[Knowledge folder]
  Chat --> Agent[Server-side AI agent]
  Agent --> Folder
  Agent --> Prompts
  Agent --> Index[Local knowledge index]
  Agent --> Gemini[Gemini API]
  Agent --> Logs[Operational logs]
```

Discussion focus: confirm that v1 really has no login, no upload, no end-user folder picker, and no public internet search.

## 2. Dependency Direction

```mermaid
flowchart LR
  Routes[Route handlers] --> Services[Application services]
  UI[React UI] --> Routes
  Services --> Domain[Domain ports and types]
  GeminiAdapter[Gemini adapter] --> Domain
  FsAdapter[Filesystem adapter] --> Domain
  ParserAdapters[Parser adapters] --> Domain
  IndexAdapter[Index adapter] --> Domain
  PromptAdapter[Prompt adapter] --> Domain
```

Discussion focus: implementation should not import Gemini SDK, parser libraries, or filesystem APIs from application services directly.

## 3. Indexing Flow

```mermaid
flowchart TD
  Config[Configured knowledge roots] --> Guard[Normalize and root-guard paths]
  Guard --> Scan[Scan supported files]
  Scan --> Parse{File type}
  Parse --> MD[Markdown text]
  Parse --> PDF[PDF text]
  Parse --> DOCX[Word text]
  Parse --> XLSX[Workbook sheets]
  Parse --> IMG[Gemini image descriptor]
  MD --> Chunk[Create source chunks]
  PDF --> Chunk
  DOCX --> Chunk
  XLSX --> Chunk
  IMG --> Chunk
  Chunk --> Store[Write .cache/knowledge-index]
  Scan --> Skip[Log skipped files with reason]
```

Discussion focus: decide the first sample corpus and measure whether file-backed indexing is enough.

## 4. Answer Pipeline

```mermaid
stateDiagram-v2
  [*] --> Received
  Received --> Retrieve
  Retrieve --> Unsupported: no relevant source
  Retrieve --> ComposePrompts: relevant chunks found
  ComposePrompts --> Generate
  Generate --> Validate
  Validate --> ReturnGrounded: valid grounded answer
  Validate --> Repair: invalid first attempt
  Repair --> ValidateRepaired
  ValidateRepaired --> ReturnGrounded: valid after repair
  ValidateRepaired --> ReturnValidationFailure: still invalid
  Unsupported --> [*]
  ReturnGrounded --> [*]
  ReturnValidationFailure --> [*]
```

Discussion focus: validation protects the product promise that unsupported claims are worse than cautious failure.

## 5. Reference Data Shape

```mermaid
classDiagram
  class AgentResponse {
    boolean ok
    string answer
    Reference[] references
    Unsupported unsupported
    Error error
    Diagnostics diagnostics
  }
  class Reference {
    string fullPath
    string fileType
    string workbookSheet
    number page
    string section
  }
  class SourceChunk {
    string chunkId
    string sourceId
    string text
    Reference reference
  }
  AgentResponse --> Reference
  SourceChunk --> Reference
```

Discussion focus: full path is required because file-level verification is part of the user trust model.

## 6. Deployment Envelope

```mermaid
flowchart LR
  DevMachine[Local/internal Node server] --> Repo[Project repo]
  Repo --> Knowledge[knowledge-folders/default]
  Repo --> PromptFiles[prompts]
  Repo --> Cache[.cache/knowledge-index]
  DevMachine --> GeminiAPI[Gemini API]
```

Discussion focus: do not assume serverless deployment until the team decides where configured folders live outside a local/internal runtime.
