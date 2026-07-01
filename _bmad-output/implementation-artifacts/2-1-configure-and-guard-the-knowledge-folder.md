---
baseline_commit: a49727be9bf3134f28b3e2467d187033e9c6f8c0
---

# Story 2.1: Configure And Guard The Knowledge Folder

Status: done

## Story

As a builder,
I want the assistant to use a repo-local configured knowledge folder,
so that retrieval is bounded to approved internal materials.

## Acceptance Criteria

1. Given the app starts with default configuration, when the knowledge root is resolved, then it points to `knowledge-folders/default/` inside the project repository and the folder path is stored/configured server-side only.
2. Given a file path is scanned or retrieved, when the system normalizes the path, then the path is rejected unless it remains inside a configured Knowledge Folder and rejected paths are not indexed or returned as references.
3. Given the configured folder is missing or unreadable, when folder status is checked, then the system returns a typed `missing_folder` or unreadable-folder error and the app does not search outside the configured folder.

## Tasks / Subtasks

- [x] Add server-side knowledge root domain/config types (AC: 1)
  - [x] Define `KnowledgeRoot` and folder status/result types in the domain layer without exposing them to browser UI props.
  - [x] Add a server-side resolver that defaults to the repo-local `knowledge-folders/default/` folder.
  - [x] Keep the configured path server-owned; do not add a browser folder picker, upload control, admin UI, or client-side filesystem access.
- [x] Implement path normalization and boundary guard behavior (AC: 2)
  - [x] Normalize candidate scanned/retrieved paths with Node path APIs.
  - [x] Accept only paths that remain inside a configured knowledge root, including nested descendants.
  - [x] Reject traversal, sibling, absolute outside-root, and root-prefix lookalike paths.
  - [x] Ensure rejected paths cannot be returned as `Reference.fullPath` values by exposing a guard utility/result that later index/retrieval stories must use.
- [x] Implement folder status checks for missing and unreadable roots (AC: 3)
  - [x] Check whether the resolved root exists and is a directory.
  - [x] Return typed `missing_folder` when the configured root is absent.
  - [x] Return typed `unreadable_source` or an equivalent unreadable-folder status when the root cannot be read.
  - [x] Do not fall back to parent directories, user home directories, process cwd scans, or any unconfigured folder.
- [x] Add focused automated coverage (AC: 1, 2, 3)
  - [x] Test default resolution to `knowledge-folders/default/` under the repository root.
  - [x] Test accepted in-root descendants and rejected traversal/outside-root/prefix-lookalike paths.
  - [x] Test missing folder status with the typed error code.
  - [x] Test unreadable folder handling if the platform supports a reliable permission scenario; otherwise unit-test the stat/readdir failure path through dependency injection.
- [x] Run validation before completion (AC: 1, 2, 3)
  - [x] Run `npm test`.
  - [x] Run `npm run lint`.
  - [x] Run `npm run build`.

## Dev Notes

### Architecture Requirements

- Preserve the hexagonal dependency direction. Folder configuration and path guarding should live in domain/application/filesystem adapter boundaries; React UI and route handlers must not own filesystem policy. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1---Hexagonal-dependency-direction`]
- Continue using the single Next.js App Router TypeScript app. This story adds server-side foundation for configured knowledge roots inside the existing repo, not a separate service. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-2---Single-Next.js-prototype-shell`]
- v1 knowledge roots resolve under `knowledge-folders/default/`. Every scanned or retrieved file path must be normalized and rejected unless it remains inside a configured root. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-4---Repo-local-configured-knowledge-roots`]
- This story is the guard foundation for later ingestion and retrieval. Do not implement Markdown/PDF/Word/Excel/image parsing, index writing, retrieval scoring, prompt loading, or Gemini calls here; those are owned by later stories. [Source: `_bmad-output/planning-artifacts/epics.md#Story-2.2-Ingest-Markdown-And-Text-Like-Sources-Into-The-Index`]
- Use typed errors already defined in the domain contract: `missing_folder` and `unreadable_source` are available in `ChatErrorCode`. [Source: `src/domain/types.ts`]

### Existing Code To Preserve

- `src/domain/types.ts` currently owns `Reference`, `ChatErrorCode`, `AgentResponse`, `ChatMessage`, and `ChatRequest`. Extend domain types here rather than creating duplicate API-envelope types.
- `src/domain/ports.ts` is currently empty and can receive filesystem/config ports if needed.
- `app/api/agent/chat/route.ts` currently validates chat requests and returns the established structured envelope. Do not make browser code read folder paths directly.
- `knowledge-folders/default/` exists as the configured v1 corpus folder from the initial app seed. Keep it repo-local and do not scan outside it.

### Implementation Guidance

- Prefer small pure functions for path policy so they can be tested without platform-specific filesystem permissions.
- Use `path.resolve`, `path.relative`, and separator-aware checks instead of string prefix checks. A path such as `knowledge-folders/default-sibling/file.md` must not pass because it starts with the same characters.
- Treat the configured root itself and descendants as in scope. Reject relative traversal like `../`, absolute paths outside the root, and paths that normalize outside after symlink-free lexical resolution.
- Keep returned internal paths normalized as absolute paths for guard checks. Later reference UI expects full paths for source references, but only guarded in-root paths should reach that stage.
- If adding a status endpoint now, keep it server-side and typed; however this story can be satisfied with application/adapter functions plus tests if no route is needed yet.

### Testing Requirements

- Use Vitest, matching the current test setup.
- Add tests near the new module(s), likely under `src/adapters/filesystem` or `src/application`, rather than mixing filesystem policy into UI tests.
- Mock or inject `fs` operations for missing/unreadable folder checks where OS permission semantics would be flaky.
- Run `npm test`, `npm run lint`, and `npm run build` before moving the story to review.

### Previous Story Intelligence

- Story 1.1 created the Next.js baseline and seed folders including `knowledge-folders/default/`.
- Story 1.2 established the typed `/api/agent/chat` request/response envelope and `ChatErrorCode`.
- Story 1.3 established server statelessness for chat conversation history; do not add persisted chat records while adding folder config.
- Story 1.4 established typed runtime error rendering in the UI; backend `missing_folder`/`unreadable_source` results should remain compatible with that shape.
- Story 1.5 reinforced responsive/UI boundaries; this story should be mostly server-side and should not alter the first-screen chat shell.

### References

- `_bmad-output/planning-artifacts/epics.md#Story-2.1-Configure-And-Guard-The-Knowledge-Folder`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md`
- `_bmad-output/planning-artifacts/prds/prd-ford-training-2026-06-30/prd.md`
- `_bmad-output/implementation-artifacts/1-5-render-the-chat-shell-responsively-and-accessibly.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- 2026-07-01: Captured baseline commit `a49727be9bf3134f28b3e2467d187033e9c6f8c0`.
- 2026-07-01: Started implementation and moved story to in-progress.
- 2026-07-01: Added knowledge-root tests covering default resolution, guarded in-root paths, traversal/outside/prefix-lookalike rejection, and missing/unreadable statuses.
- 2026-07-01: `npm test` passed with 4 files and 29 tests.
- 2026-07-01: `npm run lint` passed.
- 2026-07-01: `npm run build` passed with Next.js 16.2.9.
- 2026-07-01: Code review identified symlink/junction escape hardening and a `..name` path guard edge case; patched adapter and tests.
- 2026-07-01: Post-review `npm test` passed with 4 files and 32 tests.
- 2026-07-01: Post-review `npm run lint` passed.
- 2026-07-01: Post-review `npm run build` passed with Next.js 16.2.9.

### Completion Notes List

- Added domain types for configured knowledge roots, status results, and guarded path results.
- Added a server-side filesystem adapter that resolves the default repo-local root, guards candidate paths with normalized path checks, and reports typed folder status errors.
- Added focused Vitest coverage for the configured folder boundary and status behaviors without adding browser folder controls or ingestion scope.
- Hardened path guarding to verify real filesystem paths before approval, reject symlinked roots, and allow valid in-root child names that start with two dots.

### File List

- `_bmad-output/implementation-artifacts/2-1-configure-and-guard-the-knowledge-folder.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `src/adapters/filesystem/knowledge-root-adapter.test.ts`
- `src/adapters/filesystem/knowledge-root-adapter.ts`
- `src/domain/types.ts`

## Change Log

- 2026-07-01: Story created with implementation context.
- 2026-07-01: Implemented configured knowledge root guard foundation and moved story to review.
- 2026-07-01: Addressed code review path-boundary hardening and moved story to done.

## Senior Developer Review (AI)

Outcome: Approve

Review date: 2026-07-01

### Action Items

- None.

### Notes

- Reviewed implementation against Story 2.1 acceptance criteria and current diff.
- Code review found path-boundary hardening issues before approval: in-root symlinks or junctions could resolve outside the configured root, the configured root itself could be a symlink, and a valid child segment beginning with two dots could be rejected.
- The adapter now checks lexical and real paths before approving a candidate, rejects symlinked configured roots, and uses separator-aware `..` checks.
- Final checks after review: `npm test`, `npm run lint`, and `npm run build` passed.
