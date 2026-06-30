---
stepsCompleted:
  - step-01-validate-prerequisites
  - step-02-design-epics
inputDocuments:
  - _bmad-output/planning-artifacts/prds/prd-ford-training-2026-06-30/prd.md
  - _bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md
  - _bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md
  - _bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/STAKEHOLDER-WALKTHROUGH.md
  - _bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/DIAGRAM-DISCUSSION.md
  - _bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md
  - _bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md
---

# ford-training - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for ford-training, decomposing the requirements from the PRD, UX Design if it exists, and Architecture requirements into implementable stories.

## Requirements Inventory

### Functional Requirements

FR1: Any internal user can open the website and start a chat without authentication; v1 must not include login, signup, profile, or role-selection flows.

FR2: Users can submit natural-language plain-text questions through the chat interface, see loading or streaming state while an answer is generated, and retain visible conversation history for the active browser session only.

FR3: Users can read AI Agent answers in the chat interface, with visible References near the answer they support and support for multiple file References when multiple files contributed.

FR4: The system can be configured with one or more Knowledge Folders, with the first folder provided inside the project repository; the agent must not search outside configured folders and the chat UI must show a clear error if a folder is missing or unreadable.

FR5: The system can extract searchable content from images, PDFs, Word documents, Markdown files, and Excel workbooks; unsupported, corrupt, or unreadable files are skipped with logged reasons.

FR6: For each user question, the AI Agent retrieves relevant Knowledge Source content before generating an answer, prefers retrieved source content over general model knowledge for internal-material questions, and retains enough metadata to produce file-level References.

FR7: When retrieved content is insufficient, the AI Agent returns an Unsupported Answer instead of inventing a response, clearly stating that the answer could not be confirmed from available files.

FR8: The system can call `gemini-2.5-flash` for answer generation, with model identifier and API credentials provided through environment or configuration and clear errors for missing or invalid configuration.

FR9: The AI Agent loads prompt instructions from separate Guard Rail, Validation, Workflow Instruction, and Output Restriction folders, composes them deterministically, and reloads prompt changes without a server restart.

FR10: The AI Agent validates generated answers before returning them, checks output restrictions, source-backed References, and unsupported-answer grounding, and permits one repair attempt before returning a clear failure response.

FR11: Answers based on retrieved Knowledge Sources include full file paths as References, with workbook and sheet for Excel when available and optional page or section metadata.

FR12: When an answer uses multiple Knowledge Sources, the system can show multiple deduplicated References and must not imply a file was used if it was not part of retrieved context.

### NonFunctional Requirements

NFR1: The AI Agent must only search configured Knowledge Folders and must not search outside the configured scope.

NFR2: Gemini API credentials must never be exposed to browser code; browser code must call backend routes and backend code must call Gemini.

NFR3: The system must not intentionally send files outside the configured retrieval and Gemini answer-generation flow.

NFR4: Logs should avoid storing full sensitive document content unless explicitly enabled for debugging; normal logs may include filenames and operational metadata.

NFR5: The chat interface should return understandable error messages for missing configuration, unreadable folders, unsupported files, and Gemini API failures.

NFR6: The backend should avoid crashing the whole app because one Knowledge Source is corrupt or unreadable.

NFR7: The system should degrade by skipping problematic files and reporting operational errors in logs.

NFR8: The prototype should answer typical questions within an acceptable interactive window, with a target under 15 seconds for small to medium folders.

NFR9: The system should log folder scan results, skipped files, retrieval result count, Gemini call failures, validation failures, and answer-generation errors.

NFR10: The chat UI should be keyboard usable.

NFR11: Text contrast should be readable.

NFR12: Loading, error, and empty states should be visually clear.

NFR13: The prototype should achieve useful grounded answers for at least 70% of answerable test questions with file-level References.

NFR14: The prototype should return Unsupported Answers for at least 90% of unanswerable test questions instead of fabricated answers.

NFR15: Prototype test files across image, PDF, Word, Markdown, and Excel formats should be ingested or skipped with clear logged reasons.

NFR16: A builder should be able to change agent behavior by editing the appropriate Prompt Layer file without changing application code.

### Additional Requirements

- Use a single Next.js App Router TypeScript app as the prototype shell, with React UI and server-side route handlers in the same repository.
- Preserve hexagonal dependency direction: application services own chat orchestration, retrieval, validation, prompt composition, and indexing policy; adapters own React, route handlers, filesystem, parser libraries, index storage, prompt files, and Gemini calls.
- Only server-side adapters may import `@google/genai` or read `GEMINI_API_KEY`.
- Configure v1 knowledge roots under `knowledge-folders/default/`.
- Normalize every scanned or retrieved file path and reject it unless it remains inside a configured knowledge root.
- Use a file-backed JSON index under `.cache/knowledge-index/` as the retrieval boundary.
- Index records must carry `chunkId`, `sourceId`, `fullPath`, `fileType`, optional locator metadata, text excerpt or image descriptor, and timestamps.
- Convert image files into searchable descriptors through Gemini multimodal ingestion; do not add a separate OCR service unless sample-corpus evaluation proves it is needed.
- Compose prompt files in this fixed order: `guard-rail`, `validation`, `workflow-instruction`, `output-restriction`; sort files alphabetically within each folder for deterministic behavior.
- Implement the answer pipeline as retrieve, generate, validate, optional single repair, then return.
- Return validation failure rather than a fabricated fallback if repaired output still fails validation.
- API responses must include structured `references[]` objects with required `fullPath` and `fileType`, and optional `workbookSheet`, `page`, and `section`.
- Return the API envelope `{ ok, answer, references, unsupported, error, diagnostics }`; never return raw provider responses to the browser.
- Deduplicate References by `fullPath` plus locator.
- Store visible conversation history in browser session state only; server requests remain stateless except for provided recent messages, shared prompt cache, and shared retrieval index.
- Implement privacy-limited operational logging with scan counts, skipped file paths with reasons, retrieval result counts, model failures, prompt load failures, validation failures, and runtime errors.
- Target a local or internal Node.js server with filesystem access for MVP; defer cloud/serverless deployment until folder access, credential handling, and indexing semantics are redesigned.
- Use typed user-visible errors: `missing_folder`, `unreadable_source`, `gemini_config`, `gemini_call`, `prompt_load`, `validation_failed`, and `index_unavailable`.
- Seed the structure with `app/`, `src/application/`, `src/domain/`, `src/adapters/`, `src/ui/`, `prompts/`, `knowledge-folders/default/`, and `.cache/knowledge-index/`.
- Suggested implementation order is app shell and chat UI, domain/API envelope, prompt loading and status endpoint, folder guard and Markdown ingestion, PDF/Word/Excel/image ingestion, file-backed index and retrieval, Gemini generation, validation/repair, then logging and polished error states.
- Use a small mixed-format corpus before broad testing, including at least one answerable and one unanswerable question per supported file type.

### UX Design Requirements

UX-DR1: Build the first viewport as the usable chat surface, with no marketing hero, onboarding wall, login, signup, profile, role selection, upload affordance, or folder picker in v1.

UX-DR2: Implement the defined design tokens for colors, typography, spacing, radii, and component surfaces from `DESIGN.md`, including restrained work-tool styling and semantic state colors.

UX-DR3: Use a responsive layout with a main chat column and optional synchronized reference/diagnostic side panel on desktop, and a single-column layout with references below answers on tablet and mobile.

UX-DR4: Keep the composer anchored near the bottom of the chat surface without covering the latest answer, and support multi-line plain-text questions.

UX-DR5: Implement a chat composer with an accessible name, disabled submit for empty questions, `Enter` submit behavior in single-line mode, and `Shift+Enter` line break behavior.

UX-DR6: Preserve submitted user messages exactly as visible conversation history for the active browser session.

UX-DR7: Implement assistant answer presentation with answer text, answer state, loading or streaming support, validation status when relevant, and References attached to the answer they support.

UX-DR8: Implement Reference cards that show full file path, file type, workbook/sheet for Excel when available, optional page or section metadata, wrapping long paths cleanly and keeping paths copyable.

UX-DR9: Reference cards must be selectable by mouse and keyboard and open reference details for full path, file type, and optional locator metadata.

UX-DR10: Implement Unsupported Answer panels with warning treatment and direct cautious copy, without making unsupported claims look like normal grounded answers.

UX-DR11: Implement runtime error panels for missing or unreadable folder, missing Gemini configuration, Gemini credential failure, validation failure after repair, prompt load failure, and server failures.

UX-DR12: Implement an optional operational status strip for configured folder presence, indexing/scanning state, model configuration, and prompt reload state, without exposing secrets or sensitive document content.

UX-DR13: Support builder prompt-change verification through the same chat surface after prompt files change; prompt reload problems must be visible through runtime error or status UI.

UX-DR14: Apply source-aware microcopy, including "References", "I found support in these files.", "I cannot confirm that from the available files.", and builder-oriented configuration error text.

UX-DR15: Meet the accessibility floor: WCAG 2.2 AA target, keyboard navigation through composer, submit, message actions, and references, `aria-live="polite"` for loading/streaming states, assertive fatal errors, text labels in unsupported/error panels, and focus order following message order.

UX-DR16: Ensure tap/click targets meet at least 44px by 44px.

UX-DR17: Ensure long file paths wrap and remain copyable rather than being available only in tooltips or truncated forms.

UX-DR18: Implement responsive breakpoints: `>= 1024px` desktop chat plus optional side panel, `768px-1023px` single-column chat with references under answers, and `< 768px` mobile single-column with inline or single-overlay reference details.

UX-DR19: Use visual state treatments for cold ready, generating, grounded answer, unsupported answer, missing/unreadable folder, skipped source aggregation, missing Gemini configuration, validation repair, validation failure after repair, and prompt reload changed behavior.

UX-DR20: Keep the visual system compact and verification-oriented: minimal depth, borders before shadows, restrained corner radii, no decorative gradients, no generic AI-purple surfaces, and color only for state or interaction priority.

### FR Coverage Map

FR1: Epic 1 - no-auth first-screen chat access.

FR2: Epic 1 - natural-language submission, loading state, and session-only history.

FR3: Epic 1 + Epic 4 - answer display foundation, completed with reference UX.

FR4: Epic 2 - configured bounded knowledge folder scope.

FR5: Epic 2 - mixed-format ingestion and skipped-file handling.

FR6: Epic 3 - relevant source retrieval before generation.

FR7: Epic 3 - unsupported-answer behavior.

FR8: Epic 3 - Gemini model configuration and server-only generation.

FR9: Epic 3 - deterministic prompt layer loading and reload.

FR10: Epic 3 - answer validation and one repair attempt.

FR11: Epic 4 - file-level References with full paths and optional locators.

FR12: Epic 4 - multiple deduplicated References.

## Epic List

### Epic 1: First-Screen Grounded Chat Shell

Internal users can open the app, ask questions without login, see session-only conversation history, and receive clear chat/loading/error states in a compact verification-oriented UI.

**FRs covered:** FR1, FR2, FR3

### Epic 2: Configured Knowledge Folder Indexing

Builders can configure the repo-local knowledge folder, ingest supported files, skip bad files safely, and maintain a file-backed searchable index with operational logs.

**FRs covered:** FR4, FR5

### Epic 3: Grounded Gemini Answer Pipeline

Users can ask questions and receive Gemini-generated answers grounded in retrieved source chunks, with deterministic prompt layers, validation, one repair attempt, and safe unsupported-answer behavior.

**FRs covered:** FR6, FR7, FR8, FR9, FR10

### Epic 4: Verifiable References and Answer Trust UX

Users can inspect full-path References attached to answers, including multiple deduplicated sources and optional locator metadata, through accessible reference cards/details.

**FRs covered:** FR3, FR11, FR12

### Epic 5: Incident Tracking Use Case Sample Pack

Builders can seed the knowledge folder with representative incident ticket examples and prompt instructions so the prototype can answer incident-status and SLA questions with grounded references.

**FRs covered:** FR4, FR5, FR6, FR7, FR9, FR10, FR11, FR12

## Epic 1: First-Screen Grounded Chat Shell

Internal users can open the app, ask questions without login, see session-only conversation history, and receive clear chat/loading/error states in a compact verification-oriented UI.

### Story 1.1: Open First-Screen Chat Without Authentication

As an internal user,
I want to open the website directly into the chat surface,
So that I can start asking questions without account setup or navigation friction.

**Acceptance Criteria:**

**Given** the repository is ready for implementation
**When** the initial app baseline is created
**Then** a Next.js App Router TypeScript app can run locally
**And** the baseline includes the architecture seed folders: `app/`, `src/application/`, `src/domain/`, `src/adapters/`, `src/ui/`, `prompts/`, `knowledge-folders/default/`, and `.cache/knowledge-index/`
**And** required dependencies from the architecture stack are installed or explicitly deferred with implementation notes.

**Given** the app is running
**When** an internal user opens the root URL
**Then** the first screen displays the usable chat interface
**And** no login, signup, profile, role-selection, marketing hero, onboarding wall, upload control, or folder picker is shown.

**Given** the chat page is displayed on desktop and mobile widths
**When** the layout renders
**Then** the chat surface remains the primary first-viewport experience
**And** the layout follows the compact verification-oriented visual direction from the UX design.

### Story 1.2: Compose And Submit A Plain-Text Question

As an internal user,
I want to type and submit a natural-language question,
So that I can ask the assistant about the configured knowledge folder.

**Acceptance Criteria:**

**Given** the chat composer is empty
**When** the page loads
**Then** the composer is focused or immediately reachable by keyboard
**And** the submit action is disabled.

**Given** the user enters a non-empty question
**When** the user submits the question
**Then** the question is added to the visible conversation exactly as entered
**And** the app sends the question to the backend chat route using the internal API contract.

**Given** the composer supports keyboard input
**When** the user presses `Enter` in single-line mode
**Then** the question is submitted
**And** when the user presses `Shift+Enter`, a line break is inserted instead.

### Story 1.3: Preserve Session-Only Conversation History

As an internal user,
I want my visible conversation to remain during the active browser session,
So that I can keep context while evaluating answers without creating persistent chat records.

**Acceptance Criteria:**

**Given** a user has submitted one or more questions in the current browser session
**When** the chat UI re-renders during that session
**Then** previous user and assistant messages remain visible.

**Given** the user starts a new browser session
**When** the chat page is opened
**Then** previous conversation history is not loaded from server-side persistent storage
**And** the backend does not create saved chat records for v1.

### Story 1.4: Show Loading, Runtime Error, And Empty States

As an internal user,
I want clear states while the assistant is ready, generating, or unable to respond,
So that I understand what is happening without guessing.

**Acceptance Criteria:**

**Given** the chat has no messages
**When** the page is ready
**Then** the UI shows a cold-ready state with the composer available
**And** it does not block usage behind explanatory onboarding.

**Given** a question has been submitted
**When** the backend response is pending
**Then** the UI shows a loading or streaming state using `aria-live="polite"`
**And** the submitted question remains visible.

**Given** the UI receives a typed runtime error fixture or backend response such as `missing_folder`, `gemini_config`, `prompt_load`, `validation_failed`, or `index_unavailable`
**When** the response is rendered
**Then** the UI shows a clear error panel with builder-oriented next-step text
**And** fatal errors are announced assertively for assistive technology
**And** backend production of these typed errors may be completed by the later stories that own each backend capability.

### Story 1.5: Render The Chat Shell Responsively And Accessibly

As an internal user,
I want the chat interface to be usable across desktop, tablet, and mobile,
So that I can ask and review questions from common internal work devices.

**Acceptance Criteria:**

**Given** the viewport is at least `1024px` wide
**When** the chat page renders
**Then** the main chat column is displayed with room for an optional reference or diagnostics side panel.

**Given** the viewport is between `768px` and `1023px`
**When** the chat page renders
**Then** the chat uses a single-column layout
**And** status content may wrap without overlapping messages or controls.

**Given** the viewport is below `768px`
**When** the user interacts with the composer and latest answer
**Then** the composer remains reachable without covering the latest answer.

**Given** a keyboard-only user navigates the page
**When** they press `Tab` through controls
**Then** focus moves through composer, submit, messages, and available message actions in a logical order
**And** tap/click targets are at least `44px` by `44px`.

## Epic 2: Configured Knowledge Folder Indexing

Builders can configure the repo-local knowledge folder, ingest supported files, skip bad files safely, and maintain a file-backed searchable index with operational logs.

### Story 2.1: Configure And Guard The Knowledge Folder

As a builder,
I want the assistant to use a repo-local configured knowledge folder,
So that retrieval is bounded to approved internal materials.

**Acceptance Criteria:**

**Given** the app starts with default configuration
**When** the knowledge root is resolved
**Then** it points to `knowledge-folders/default/` inside the project repository
**And** the folder path is stored/configured server-side only.

**Given** a file path is scanned or retrieved
**When** the system normalizes the path
**Then** the path is rejected unless it remains inside a configured Knowledge Folder
**And** rejected paths are not indexed or returned as references.

**Given** the configured folder is missing or unreadable
**When** folder status is checked
**Then** the system returns a typed `missing_folder` or unreadable-folder error
**And** the app does not search outside the configured folder.

### Story 2.2: Ingest Markdown And Text-Like Sources Into The Index

As a builder,
I want Markdown files in the configured folder to become searchable source chunks,
So that the prototype can prove retrieval with a simple source type first.

**Acceptance Criteria:**

**Given** the configured folder contains readable Markdown files
**When** indexing runs
**Then** the system extracts text content from those files
**And** writes source chunks to `.cache/knowledge-index/`.

**Given** a Markdown source is indexed
**When** its index records are inspected
**Then** each record includes `chunkId`, `sourceId`, `fullPath`, `fileType`, text excerpt, and timestamps.

**Given** a Markdown file is unreadable
**When** indexing runs
**Then** that file is skipped
**And** the skip reason is logged without crashing the indexing process.

### Story 2.3: Ingest PDF, Word, And Excel Sources

As a builder,
I want PDFs, Word documents, and Excel workbooks to become searchable source chunks,
So that internal materials across common office formats can support answers.

**Acceptance Criteria:**

**Given** the configured folder contains readable PDF files
**When** indexing runs
**Then** PDF text is extracted through the PDF parser adapter
**And** chunks include file-level metadata and optional page metadata when available.

**Given** the configured folder contains readable Word documents
**When** indexing runs
**Then** document text is extracted through the Word parser adapter
**And** chunks include full source path and file type metadata.

**Given** the configured folder contains readable Excel workbooks
**When** indexing runs
**Then** workbook and sheet content is extracted where possible
**And** chunks retain workbook/sheet metadata for future References.

**Given** any PDF, Word, or Excel source is corrupt or unsupported
**When** indexing runs
**Then** the source is skipped with a logged reason
**And** other sources continue indexing.

### Story 2.4: Create Server-Side Gemini Adapter Foundation

As a builder,
I want a minimal server-side Gemini adapter and configuration foundation,
So that image ingestion can generate descriptors without exposing credentials or depending on future answer-generation stories.

**Acceptance Criteria:**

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

### Story 2.5: Ingest Image Sources With Gemini Descriptors

As a builder,
I want image files to be converted into searchable descriptors,
So that image-based internal material can participate in retrieval without a separate OCR service.

**Acceptance Criteria:**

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

### Story 2.6: Build Index Status And Privacy-Limited Operational Logs

As a builder,
I want indexing status and operational logs,
So that I can debug source coverage without exposing sensitive document contents.

**Acceptance Criteria:**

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

## Epic 3: Grounded Gemini Answer Pipeline

Users can ask questions and receive Gemini-generated answers grounded in retrieved source chunks, with deterministic prompt layers, validation, one repair attempt, and safe unsupported-answer behavior.

### Story 3.1: Retrieve Relevant Source Chunks For A Question

As an internal user,
I want my question to be matched against indexed source content,
So that answers can be grounded in the configured knowledge folder.

**Acceptance Criteria:**

**Given** the index contains source chunks
**When** the user submits a question
**Then** the backend retrieves relevant chunks before answer generation
**And** retrieved chunks include reference metadata needed for file-level References.

**Given** the index is unavailable or unreadable
**When** retrieval is requested
**Then** the backend returns a typed `index_unavailable` error
**And** no Gemini answer generation is attempted.

**Given** no relevant chunks are found
**When** retrieval completes
**Then** the answer pipeline moves to unsupported-answer handling
**And** it does not ask Gemini to invent an answer from general knowledge.

### Story 3.2: Load Prompt Layers In Deterministic Order

As a builder,
I want the agent to load prompt instructions from separate prompt folders,
So that guard rails, validation, workflow, and output shape can be changed independently.

**Acceptance Criteria:**

**Given** prompt files exist in `prompts/guard-rail/`, `prompts/validation/`, `prompts/workflow-instruction/`, and `prompts/output-restriction/`
**When** a chat request is processed
**Then** the backend composes prompt layers in that fixed folder order
**And** files inside each folder are applied alphabetically.

**Given** a prompt file changes
**When** a later chat request is processed
**Then** the updated prompt content is used without requiring a server restart
**And** diagnostics can indicate that prompt content was reloaded.

**Given** a required prompt folder or file cannot be loaded
**When** prompt composition runs
**Then** the backend returns a typed `prompt_load` error
**And** the UI can show a clear runtime error state.

### Story 3.3: Generate Grounded Answers With Gemini Server-Side

As an internal user,
I want the assistant to generate answers using Gemini and retrieved context,
So that I get concise help based on internal files.

**Acceptance Criteria:**

**Given** relevant chunks, prompt layers, and the shared server-side Gemini adapter foundation are available
**When** answer generation runs
**Then** the answer-generation adapter calls `gemini-2.5-flash` through the shared Gemini foundation
**And** the browser never receives Gemini credentials or raw provider responses.

**Given** Gemini configuration is missing or invalid
**When** answer generation is requested
**Then** the backend returns a typed `gemini_config` error
**And** no credential values are included in the response or logs.

**Given** the Gemini API call fails
**When** the failure is handled
**Then** the backend returns a typed `gemini_call` error
**And** operational logs include enough metadata to debug without logging full sensitive document content.

### Story 3.4: Return Safe Unsupported Answers

As an internal user,
I want the assistant to say when available files do not support an answer,
So that I do not act on fabricated information.

**Acceptance Criteria:**

**Given** retrieval finds no relevant source chunks
**When** the answer pipeline completes
**Then** the response includes `unsupported.reason` as `no_relevant_source`
**And** the answer clearly states that no relevant source was found in the configured folder.

**Given** retrieval finds weak or insufficient grounding
**When** the pipeline determines the question cannot be answered confidently
**Then** the response includes `unsupported.reason` as `insufficient_grounding`
**And** the response avoids unsupported factual claims.

**Given** an unsupported answer is shown in the UI
**When** the user reads it
**Then** it uses warning treatment and source-aware copy
**And** it may suggest rephrasing the question or adding the relevant source file.

### Story 3.5: Validate Answers And Attempt One Repair

As an internal user,
I want generated answers to be validated before I see them,
So that source-backed answers include references and unsupported answers stay cautious.

**Acceptance Criteria:**

**Given** Gemini returns a draft source-backed answer
**When** validation runs
**Then** the validator checks output restrictions and verifies that source-backed answers include References.

**Given** Gemini returns a draft unsupported answer
**When** validation runs
**Then** the validator checks that the answer avoids unsupported claims
**And** the answer follows the unsupported-answer format.

**Given** the first validation attempt fails
**When** repair is attempted
**Then** the backend performs at most one Gemini repair attempt using validation failure details.

**Given** the repaired answer still fails validation
**When** the pipeline returns a response
**Then** it returns a typed `validation_failed` response
**And** it does not fabricate a fallback answer.

### Story 3.6: Return The Structured Chat API Envelope

As a frontend developer,
I want every chat response to use a consistent structured envelope,
So that the UI can render grounded answers, unsupported answers, errors, diagnostics, and references without guessing.

**Acceptance Criteria:**

**Given** a chat request succeeds with a grounded answer
**When** the API returns
**Then** the response follows `{ ok, answer, references, unsupported, error, diagnostics }`
**And** `ok` is true with `answer` and `references` populated as appropriate.

**Given** a chat request results in unsupported handling
**When** the API returns
**Then** the response follows the same envelope
**And** `unsupported` is populated with a reason and user-visible message.

**Given** a chat request fails due to configuration, prompt, index, Gemini, or validation failure
**When** the API returns
**Then** the response follows the same envelope
**And** `error.code` uses a known typed error code.

## Epic 4: Verifiable References and Answer Trust UX

Users can inspect full-path References attached to answers, including multiple deduplicated sources and optional locator metadata, through accessible reference cards/details.

### Story 4.1: Render Grounded Answers With Attached References

As an internal user,
I want source References to appear with the answer they support,
So that I can immediately see whether an answer is grounded.

**Acceptance Criteria:**

**Given** the backend returns a grounded answer with one or more References
**When** the answer is rendered
**Then** the answer text appears with a visible "References" section nearby
**And** references are not hidden in a collapsed footnote by default.

**Given** the backend returns a grounded answer with no References
**When** the response is rendered
**Then** the UI treats the response as invalid or error-like according to the validation state
**And** it does not present the answer as confidently source-backed.

**Given** the answer is displayed on mobile
**When** References are rendered
**Then** they appear directly below the answer they support.

### Story 4.2: Display Full File-Level Reference Cards

As an internal user,
I want each Reference card to show the full source path and file type,
So that I can manually verify the answer against the source file.

**Acceptance Criteria:**

**Given** a Reference includes `fullPath` and `fileType`
**When** the Reference card renders
**Then** both values are visible to the user
**And** the full path wraps cleanly instead of being truncated as the only visible copy.

**Given** a Reference path is long
**When** the user views it on desktop, tablet, or mobile
**Then** the path remains readable and copyable
**And** it does not overlap other UI elements.

**Given** a Reference has optional `page`, `section`, or `workbookSheet` metadata
**When** the Reference card renders
**Then** available locator metadata is shown clearly without implying unavailable precision.

### Story 4.3: Support Multiple Deduplicated References

As an internal user,
I want answers that use multiple sources to show each relevant source once,
So that I can understand the evidence without seeing noisy duplicates.

**Acceptance Criteria:**

**Given** an answer uses multiple Knowledge Sources
**When** the UI renders References
**Then** multiple Reference cards are shown.

**Given** the backend returns duplicate References with the same `fullPath` and locator
**When** References are prepared for display
**Then** duplicates are removed or not rendered twice.

**Given** two References share the same `fullPath` but different locator metadata
**When** References are rendered
**Then** both may appear if they point to distinct pages, sections, or workbook sheets.

**Given** a source was not part of retrieved context
**When** the answer is displayed
**Then** the UI does not imply that source was used.

### Story 4.4: Open Accessible Reference Details

As an internal user,
I want to select a Reference card and inspect its details,
So that I can copy or manually open the source path with confidence.

**Acceptance Criteria:**

**Given** a Reference card is visible
**When** the user clicks it or selects it by keyboard
**Then** reference details open inline or in a single accessible overlay
**And** the details include full path, file type, and any available locator metadata.

**Given** reference details are open
**When** the user presses `Esc`
**Then** the details close
**And** focus returns to the originating Reference card or a logical nearby control.

**Given** a keyboard-only user navigates the references
**When** they tab through Reference cards and details
**Then** focus order follows message order and references remain operable without a mouse.

### Story 4.5: Distinguish Grounded, Unsupported, And Failed Answers

As an internal user,
I want grounded answers, unsupported answers, and validation failures to look and read differently,
So that I do not confuse cautious failure with verified information.

**Acceptance Criteria:**

**Given** an answer is grounded and has References
**When** it is rendered
**Then** it uses normal assistant-answer treatment with visible References.

**Given** an answer is unsupported
**When** it is rendered
**Then** it uses warning treatment and copy such as "I cannot confirm that from the available files."
**And** it does not show fabricated References.

**Given** validation fails after repair
**When** the result is rendered
**Then** the UI shows a clear failure response such as "The answer did not pass validation."
**And** no fabricated fallback answer is shown.

### Story 4.6: Surface Reference And Answer Diagnostics Safely

As a builder,
I want safe diagnostics about references and retrieval results,
So that I can evaluate prototype quality without exposing sensitive content.

**Acceptance Criteria:**

**Given** the backend returns diagnostics such as retrieved count, skipped source count, or prompt reload status
**When** the chat response is rendered
**Then** the UI may show compact operational diagnostics in the status strip or answer area
**And** diagnostics do not expose secrets or full sensitive document content.

**Given** an answer includes References
**When** diagnostics are available
**Then** the UI can help distinguish source-backed answers from unsupported or failed states
**And** diagnostics remain visually secondary to the answer and References.

**Given** no diagnostics are returned
**When** the answer is rendered
**Then** the UI still renders answer state and References correctly.

## Epic 5: Incident Tracking Use Case Sample Pack

Builders can seed the knowledge folder with representative incident ticket examples and prompt instructions so the prototype can answer incident-status and SLA questions with grounded references.

**Planning note:** Epic 5 is prototype validation and sample-pack work. It helps prove the grounded-answer pipeline and success metrics after the core MVP capabilities are in place; it is not required to bootstrap the core chat/index/retrieval shell.

### Story 5.1: Create Sample Incident Ticket Files With Status And SLA Outcomes

As a builder,
I want representative incident ticket files with both healthy and unhealthy SLA/status examples,
So that the prototype can be tested against realistic incident-tracking questions.

**Acceptance Criteria:**

**Given** the sample corpus is prepared
**When** the incident use case files are created
**Then** they are placed under the configured knowledge folder, such as `knowledge-folders/default/incidents/`
**And** they are ingestible by the existing knowledge-folder indexing flow.

**Given** the sample incident files are reviewed
**When** their contents are inspected
**Then** they include tickets with resolved or completed status and SLA met outcomes
**And** they include tickets with open, pending, breached, or at-risk status and SLA not met or nearing-breach outcomes.

**Given** each sample ticket is inspected
**When** the ticket fields are read
**Then** each ticket includes at least ticket ID, title, severity or priority, status, opened time, SLA target, current or resolved time, SLA outcome, owner or team, customer or affected service, and resolution or next action.

**Given** the sample files are indexed
**When** retrieval results are generated for incident questions
**Then** source chunks retain full file paths and enough ticket metadata to support file-level References.

### Story 5.2: Add Incident Guard Rail Instructions

As a builder,
I want incident-specific guard rail instructions,
So that the assistant avoids unsafe or unsupported incident-management claims.

**Acceptance Criteria:**

**Given** the incident prompt pack is created
**When** guard rail instructions are added
**Then** they are stored in `prompts/guard-rail/` using a deterministic filename such as `incident-tracking.md`.

**Given** the assistant answers incident questions
**When** the user asks about ticket status, SLA, ownership, customer impact, or next actions
**Then** the guard rail instructs the assistant to rely on retrieved incident files rather than general assumptions.

**Given** retrieved files do not support a requested incident claim
**When** the assistant prepares an answer
**Then** the guard rail requires the assistant to state that it cannot confirm the claim from available incident files.

**Given** incident data may contain operationally sensitive details
**When** the assistant answers
**Then** the guard rail prohibits exposing secrets, credentials, private personal data, or unsupported escalation instructions.

### Story 5.3: Add Incident Validation Instructions

As a builder,
I want validation instructions for incident answers,
So that status and SLA responses are checked before users see them.

**Acceptance Criteria:**

**Given** the incident prompt pack is created
**When** validation instructions are added
**Then** they are stored in `prompts/validation/` using a deterministic filename such as `incident-tracking.md`.

**Given** the assistant returns an incident answer
**When** validation runs
**Then** it checks that every stated ticket status, SLA outcome, owner, or next action is grounded in retrieved incident files.

**Given** an answer mentions SLA compliance
**When** validation runs
**Then** it checks whether the answer distinguishes SLA met, SLA breached, and SLA at risk based on source data.

**Given** an answer is unsupported
**When** validation runs
**Then** it checks that the unsupported response avoids guessing ticket details and does not invent incident IDs, owners, or deadlines.

### Story 5.4: Add Incident Workflow Instructions

As a builder,
I want workflow instructions for incident questions,
So that the assistant follows a repeatable process when analyzing status and SLA.

**Acceptance Criteria:**

**Given** the incident prompt pack is created
**When** workflow instructions are added
**Then** they are stored in `prompts/workflow-instruction/` using a deterministic filename such as `incident-tracking.md`.

**Given** the user asks about an incident ticket
**When** the assistant processes the question
**Then** the workflow tells it to identify the ticket or incident set, inspect status, compare relevant timestamps to SLA target, and determine whether the SLA is met, breached, at risk, or unknown.

**Given** multiple tickets match the user question
**When** the assistant prepares an answer
**Then** the workflow tells it to summarize each relevant ticket separately rather than blending statuses.

**Given** required fields are missing from the retrieved ticket files
**When** the assistant prepares an answer
**Then** the workflow tells it to report the missing fields and avoid calculating unsupported SLA outcomes.

### Story 5.5: Add Incident Output Restriction Instructions

As a builder,
I want output restrictions for incident answers,
So that responses are concise, structured, and easy to verify.

**Acceptance Criteria:**

**Given** the incident prompt pack is created
**When** output restriction instructions are added
**Then** they are stored in `prompts/output-restriction/` using a deterministic filename such as `incident-tracking.md`.

**Given** the assistant answers an incident-status question
**When** the answer is rendered
**Then** the answer uses a compact structure with ticket ID, status, SLA state, owner or team, next action, and References when available.

**Given** the assistant answers an SLA question
**When** the answer includes SLA interpretation
**Then** it explicitly labels the SLA state as met, breached, at risk, or unknown.

**Given** the assistant cannot confirm the answer from available files
**When** it returns an unsupported answer
**Then** the output restriction requires a short unsupported response and avoids fabricated ticket summaries.

### Story 5.6: Verify Incident Use Case Questions End To End

As a builder,
I want a small set of incident test questions,
So that I can verify the sample files and prompt instructions exercise the full grounded-answer pipeline.

**Acceptance Criteria:**

**Given** sample incident files and prompt instructions exist
**When** the builder runs incident use case tests
**Then** the test set includes at least one question about an SLA-met resolved ticket, one question about an open or pending ticket, one question about an SLA-breached ticket, one question about an at-risk ticket, and one question that is not supported by available files.

**Given** the answer is supported by sample incident files
**When** the assistant responds
**Then** the answer includes the correct ticket status and SLA state with file-level References.

**Given** the answer is not supported by sample incident files
**When** the assistant responds
**Then** it returns an Unsupported Answer instead of inventing incident details.

**Given** multiple incident files contribute to an answer
**When** the answer is rendered
**Then** multiple deduplicated References are visible and tied to the incident answer.
