---
name: Grounded Folder Assistant Stakeholder Walkthrough
status: final
created: 2026-06-30
updated: 2026-06-30
audience: stakeholders and prototype reviewers
sources:
  - ARCHITECTURE-SPINE.md
  - ../../prds/prd-ford-training-2026-06-30/prd.md
---

# Stakeholder Walkthrough

## What We Are Building

Grounded Folder Assistant is an internal web chat that answers questions from a configured folder of local files. It supports mixed source types: images, PDFs, Word documents, Markdown files, and Excel workbooks.

The user does not log in, choose folders, or upload files in v1. They ask a question, receive an answer, and see which files supported that answer.

## The Trust Model

The product should be trusted because it shows its work, not because the AI sounds confident.

Every source-backed answer includes visible file references. If the folder does not contain enough evidence, the assistant should say it cannot confirm the answer from available files.

## System View

```mermaid
flowchart LR
  User[Internal user] --> Web[Web chat]
  Web --> Server[Server-side agent]
  Server --> Folder[Configured knowledge folder]
  Server --> Prompts[Prompt layers]
  Server --> Gemini[Gemini]
  Server --> Logs[Operational logs]
  Server --> Web
```

## Why This Architecture Fits The Prototype

The architecture keeps the first version small while protecting the important boundaries:

| Boundary | Why it matters |
| --- | --- |
| Browser to server | Gemini credentials stay out of the browser. |
| Configured folder only | The assistant cannot wander across the machine. |
| Retrieval before generation | Answers are grounded in known files where possible. |
| Validation before return | The system checks citation and unsupported-answer rules. |
| Prompt folders | Builders can adjust behavior without changing app code. |

## What Happens When A User Asks

1. The user asks a question in the chat.
2. The server searches the configured folder index.
3. Relevant source chunks and file paths are assembled.
4. Prompt layers shape the agent behavior.
5. Gemini drafts an answer using the retrieved context.
6. Validation checks whether the answer follows rules and references sources.
7. The UI shows either a grounded answer with references or an unsupported answer.

## What Is In Scope For MVP

- One chat surface.
- One configured in-project knowledge folder.
- Gemini-powered answer generation.
- Mixed-format ingestion.
- File-level references.
- Prompt layer separation and automatic reload behavior.
- Basic logs for scanning, retrieval, model calls, validation, and errors.

## What Is Deliberately Deferred

- Login and user-specific permissions.
- Upload workflows.
- Admin screens.
- Production audit trails.
- Fine-grained citations as a requirement.
- Cloud deployment design.
- Vector database or enterprise search.

## Success Criteria

The prototype succeeds if reviewers can ask real questions against a sample folder, receive useful grounded answers most of the time, and see cautious unsupported answers when the sources do not support a claim.
