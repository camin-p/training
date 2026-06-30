---
title: AI Agent Website with Gemini Folder Search
status: draft
created: 2026-06-30
updated: 2026-06-30
---

# PRD: AI Agent Website with Gemini Folder Search

## 0. Document Purpose

This PRD defines a prototype internal assistance web application where any internal user can chat with an AI agent powered by a Gemini model. The agent can search configured local knowledge folders containing images, PDFs, Word documents, Markdown files, and Excel workbooks, then answer with file-level references. The PRD is written for downstream UX, architecture, and implementation planning.

## 1. Vision

The product is a simple internal assistant that helps team members ask natural-language questions against a designated folder of internal materials. Instead of manually opening many files and searching across formats, users can ask a question in a website and receive an AI-generated answer grounded in the files available to the system.

The prototype prioritizes fast learning over enterprise completeness. It does not require login, role management, or production-grade governance in v1. It must still make the source of answers visible so users can understand where information came from and verify important responses.

The AI behavior must be controlled through separate prompt layers for guard rails, validation, workflow instruction, and output restriction. This separation lets the team adjust safety rules, answer workflow, validation checks, and final response shape independently as the prototype evolves.

## 2. Target User

### 2.1 Jobs To Be Done

- Ask questions about internal documents without knowing which file contains the answer.
- Receive a concise answer with full-path references to the source files used.
- Explore knowledge across mixed file types from one chat interface.
- Prototype and evaluate whether Gemini-based internal assistance is useful before investing in authentication, admin roles, or production deployment.

### 2.2 Non-Users for v1

- External customers or public website visitors.
- Users requiring personalized permissions or document-level access control.
- Compliance, audit, or legal reviewers expecting production-grade traceability.

### 2.3 Key User Journeys

- **UJ-1. Internal user asks a question about known materials.**  
  A team member opens the website without logging in. They type a question about internal training or reference content. The system searches the configured folder, sends relevant context to the Gemini-powered agent, and returns an answer with referenced source file paths. The user opens the referenced file manually if they need to verify details. Realizes FR-1, FR-2, FR-3, FR-6.

- **UJ-2. Internal user asks a question that is not supported by available files.**  
  A team member asks for information that is not present in the configured folder. The system attempts retrieval, finds insufficient grounding, and responds that it cannot answer confidently from the available files. The response may suggest which sources were checked or that no relevant source was found. Realizes FR-2, FR-5, FR-7, FR-10.

- **UJ-3. Builder adjusts agent behavior through prompt files.**  
  A builder updates the guard rail, validation, workflow instruction, or output restriction prompt files. The system automatically reloads prompt changes, and the chat agent follows the updated instructions without source code changes or server restart. Realizes FR-8, FR-9.

## 3. Glossary

- **AI Agent** - The server-side component that receives user questions, applies prompt layers, retrieves relevant file context, calls the Gemini model, validates the result, and returns the final response.
- **Gemini Model** - The Google Gemini model configured for the prototype. v1 uses `gemini-2.5-flash`.
- **Knowledge Folder** - The configured local folder or folders that the AI Agent is allowed to search.
- **Knowledge Source** - A supported file inside a Knowledge Folder, including image, PDF, Word, Markdown, or Excel files.
- **Prompt Layer** - One of the prompt categories loaded from the prompt folder structure: Guard Rail, Validation, Workflow Instruction, or Output Restriction.
- **Reference** - A visible file-level citation included with an answer, showing which Knowledge Source contributed to the answer.
- **Unsupported Answer** - A response where the AI Agent indicates it cannot answer from available Knowledge Sources with sufficient confidence.

## 4. Features

### 4.1 Browser-Based Chat

**Description:** Users access a website and interact with the AI Agent through a chat interface. The prototype does not require login, and all users have the same access level.

#### FR-1: Open chat access

Any internal user can open the website and start a chat without authentication.

**Consequences:**
- The first screen is the usable chat interface.
- The product does not show login, signup, user profile, or role-selection flows in v1.
- All users can ask questions against the same configured Knowledge Folder.

#### FR-2: Natural-language question submission

Users can submit natural-language questions to the AI Agent from the chat interface.

**Consequences:**
- The system accepts plain-text user questions.
- The system shows a loading or streaming state while generating an answer [ASSUMPTION: streaming is preferred but not mandatory for the prototype].
- The system preserves the visible conversation history during the active browser session only.

#### FR-3: Answer display

Users can read the AI Agent answer in the chat interface, including any References returned by the system.

**Consequences:**
- Answers are displayed in a readable message format.
- References are visible near the answer they support.
- If multiple files contributed, the answer can show multiple References.

### 4.2 Knowledge Folder Search

**Description:** The AI Agent searches configured local folders for relevant information across supported file formats. The prototype focuses on file-level grounding rather than perfect document intelligence.

#### FR-4: Configured folder scope

The system can be configured with one or more Knowledge Folders that define the allowed search scope. The first Knowledge Folder should be designed during architecture and provided inside this project repository.

**Consequences:**
- The AI Agent does not search outside configured Knowledge Folders.
- Folder configuration is not controlled by end users in the chat UI for v1.
- If the folder is missing or unreadable, the chat UI shows a clear error state.

#### FR-5: Supported file ingestion

The system can extract searchable content from images, PDFs, Word documents, Markdown files, and Excel workbooks.

**Consequences:**
- Markdown and text-like content can be searched directly.
- PDF and Word files are converted into searchable text.
- Excel workbooks are searched using workbook and sheet content where extractable.
- Images are handled through Gemini multimodal understanding for the prototype, keeping the implementation simple without a separate OCR service.
- Unsupported, corrupt, or unreadable files are skipped with a logged reason.

#### FR-6: Relevant source retrieval

For each user question, the AI Agent retrieves relevant Knowledge Source content before generating the answer.

**Consequences:**
- The final answer should be grounded in retrieved content when possible.
- The AI Agent should prefer retrieved source content over general model knowledge for questions about internal materials.
- The retrieval process must retain enough metadata to produce file-level References.

#### FR-7: Insufficient-source handling

When retrieved content is insufficient to answer the question, the AI Agent returns an Unsupported Answer instead of inventing a response.

**Consequences:**
- The response clearly states that the answer could not be confirmed from available files.
- The response avoids unsupported claims.
- The response may suggest rephrasing the question or adding the relevant source file to the Knowledge Folder.

### 4.3 Gemini-Powered Agent

**Description:** The AI Agent uses a Gemini model to generate grounded answers from the user question, retrieved context, and prompt layers.

#### FR-8: Gemini model configuration

The system can call `gemini-2.5-flash` for answer generation.

**Consequences:**
- The model identifier defaults to `gemini-2.5-flash`, and API credentials are provided through environment or configuration.
- Missing or invalid Gemini configuration produces a clear server-side and user-visible error.
- Future model changes should remain configurable without requiring UI changes.

#### FR-9: Prompt layer loading

The AI Agent loads prompt instructions from separate folders for Guard Rail, Validation, Workflow Instruction, and Output Restriction.

**Consequences:**
- Prompt files are stored separately from application code.
- Each Prompt Layer can contain one or more prompt files.
- The AI Agent composes the Prompt Layers in a deterministic order.
- Prompt changes reload automatically without requiring a server restart.
- Prompt load failures are surfaced during startup, reload, or request processing.

#### FR-10: Response validation

The AI Agent validates generated answers before returning them to the user.

**Consequences:**
- Validation checks whether the answer follows output restrictions.
- Validation checks whether source-backed answers include References.
- Validation checks whether unsupported answers avoid making claims not grounded in Knowledge Sources.
- Failed validation triggers either a repair attempt or a clear failure response [ASSUMPTION: v1 allows one repair attempt before returning an error].

### 4.4 Source References

**Description:** Users must be able to see which file an answer came from. For the prototype, file-level References are required; page, section, sheet, or cell references are optional.

#### FR-11: File-level references

Answers based on retrieved Knowledge Sources include the full file paths used as References.

**Consequences:**
- Each Reference includes the full source file path.
- For Excel files, each Reference includes workbook and sheet when available.
- If available, each Reference may include page or extracted section.
- The UI makes References easy to distinguish from generated answer text.

#### FR-12: Multiple-source references

When an answer uses multiple Knowledge Sources, the system can show multiple References.

**Consequences:**
- References are deduplicated by file where appropriate.
- The answer should not imply a file was used if it was not part of retrieved context.

## 5. Prompt Structure Requirements

The prototype must maintain this prompt folder separation:

```text
prompts/
  guard-rail/
  validation/
  workflow-instruction/
  output-restriction/
```

### 5.1 Guard Rail

Defines safety, allowed behavior, refusal policy, internal-only boundaries, and rules against unsupported claims.

### 5.2 Validation

Defines checks the system applies to user input, retrieved context, answer grounding, source references, and final output quality.

### 5.3 Workflow Instruction

Defines the AI Agent's operating flow, such as how to interpret the user question, how to use retrieved context, when to ask for clarification, and when to return an Unsupported Answer.

### 5.4 Output Restriction

Defines answer format, tone, citation format, prohibited output patterns, and constraints on what should or should not be included in the final answer.

## 6. Non-Goals

- User login, SSO, account management, or role-based access control.
- Per-user, per-file, or per-folder permission models.
- Public internet search.
- Full document management features such as upload workflows, version history, approval flows, or file editing.
- Production-grade compliance, audit retention, or legal defensibility.
- Fine-grained citations as a hard requirement, such as exact PDF page or Excel cell citation.
- Drag-and-drop or browser-based file upload in MVP.
- Multi-agent orchestration beyond the single AI Agent needed for the prototype.

## 7. MVP Scope

### 7.1 In Scope

- Web chat interface.
- Backend AI Agent endpoint.
- Gemini model integration.
- Configured Knowledge Folder search.
- Support for image, PDF, Word, Markdown, and Excel file extraction.
- File-level References in answers.
- Unsupported Answer behavior when context is insufficient.
- Prompt folder separation for Guard Rail, Validation, Workflow Instruction, and Output Restriction.
- Basic logs for ingestion, retrieval, model calls, validation failures, and runtime errors.

### 7.2 Out of Scope for MVP

- Login and user permissions, because the prototype assumes equal internal access.
- End-user folder selection, because scope should be controlled by architecture/configuration.
- Drag-and-drop or browser-based file upload, deferred for future versions.
- Admin UI for prompt editing, because prompt files can be edited directly by builders.
- Production deployment hardening, unless needed for prototype evaluation.
- Continuous background indexing with complex file watchers [ASSUMPTION: initial indexing can be manual, startup-based, or on-demand].

## 8. Cross-Cutting Requirements

### 8.1 Security and Privacy

- The AI Agent must only search configured Knowledge Folders.
- Gemini API credentials must not be exposed to the browser.
- The browser must call the backend, and the backend must call Gemini.
- The system must not intentionally send files outside the configured retrieval and Gemini answer-generation flow.
- Logs should avoid storing full sensitive document content unless explicitly enabled for debugging [ASSUMPTION: prototype logs may include filenames and operational metadata].

### 8.2 Reliability

- The chat interface should return understandable error messages for missing configuration, unreadable folders, unsupported files, and Gemini API failures.
- The backend should avoid crashing the whole app because one Knowledge Source is corrupt or unreadable.
- The system should degrade by skipping problematic files and reporting operational errors in logs.

### 8.3 Performance

- The prototype should answer typical questions within an acceptable interactive window [ASSUMPTION: target is under 15 seconds for small to medium folders].
- Large folders or large files may require indexing, caching, chunking, or other architecture decisions outside this PRD.

### 8.4 Observability

- The system should log folder scan results, skipped files, retrieval results count, Gemini call failures, validation failures, and answer-generation errors.
- Logs should support debugging prototype behavior without requiring users to inspect source code.

### 8.5 Accessibility

- The chat UI should be keyboard usable.
- Text contrast should be readable.
- Loading, error, and empty states should be visually clear.

## 9. Success Metrics

### Primary

- **SM-1: Useful grounded answers.** At least 70% of prototype test questions with answers present in the Knowledge Folder receive a helpful answer with a file-level Reference. Validates FR-3, FR-6, FR-11.
- **SM-2: Safe unsupported handling.** At least 90% of test questions not answerable from the Knowledge Folder produce an Unsupported Answer rather than a fabricated answer. Validates FR-7, FR-10.

### Secondary

- **SM-3: Multi-format coverage.** Prototype test files across image, PDF, Word, Markdown, and Excel formats can be ingested or skipped with clear logged reasons. Validates FR-5.
- **SM-4: Prompt editability.** A builder can change agent behavior by editing the appropriate Prompt Layer file without changing application code. Validates FR-9.

### Counter-Metrics

- **SM-C1: Do not optimize for confident-sounding answers.** A polished answer without source grounding is worse than a cautious Unsupported Answer.
- **SM-C2: Do not optimize for broad access.** Searching more folders is not better if it weakens the configured Knowledge Folder boundary.

## 10. Open Questions

1. What exact in-project Knowledge Folder path should architecture choose for v1?
2. What document set should be used as the first prototype test corpus?
3. What maximum folder size or file count should v1 support before performance work is required?
4. Should Gemini multimodal image handling be evaluated directly against sample images before deciding whether a separate OCR step is needed later?

## 11. Assumptions Index

- FR-2: Streaming is preferred but not mandatory for the prototype.
- FR-10: v1 allows one repair attempt before returning an error.
- MVP Scope: Initial indexing can be manual, startup-based, or on-demand.
- Security and Privacy: Prototype logs may include filenames and operational metadata.
- Performance: Target answer time is under 15 seconds for small to medium folders.
