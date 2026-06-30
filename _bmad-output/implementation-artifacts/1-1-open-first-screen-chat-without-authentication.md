---
baseline_commit: 7642bb154fdb29e6af1feeb3633d1aee12ef1586
---

# Story 1.1: Open First-Screen Chat Without Authentication

Status: done

## Story

As an internal user,
I want to open the website directly into the chat surface,
so that I can start asking questions without account setup or navigation friction.

## Acceptance Criteria

1. Given the repository is ready for implementation, when the initial app baseline is created, then a Next.js App Router TypeScript app can run locally, the baseline includes `app/`, `src/application/`, `src/domain/`, `src/adapters/`, `src/ui/`, `prompts/`, `knowledge-folders/default/`, and `.cache/knowledge-index/`, and required dependencies from the architecture stack are installed or explicitly deferred with implementation notes.
2. Given the app is running, when an internal user opens the root URL, then the first screen displays the usable chat interface and no login, signup, profile, role-selection, marketing hero, onboarding wall, upload control, or folder picker is shown.
3. Given the chat page is displayed on desktop and mobile widths, when the layout renders, then the chat surface remains the primary first-viewport experience and follows the compact verification-oriented visual direction from the UX design.

## Tasks / Subtasks

- [x] Bootstrap the Next.js App Router TypeScript baseline (AC: 1)
  - [x] Add package scripts and dependencies needed to run, lint, and test the app locally.
  - [x] Configure TypeScript, Next.js, ESLint, and test tooling using project-local config files.
  - [x] Create the architecture seed folders exactly as required, including prompt layer folders and generated-index placeholder handling.
- [x] Build the root first-screen chat surface (AC: 2, 3)
  - [x] Implement `app/page.tsx` as the usable chat screen, not a landing page.
  - [x] Add reusable UI components under `src/ui/` for the chat shell/composer/status treatment as needed.
  - [x] Ensure no authentication, profile, role-selection, onboarding wall, upload affordance, or end-user folder picker appears.
- [x] Apply the UX visual direction and responsive behavior (AC: 3)
  - [x] Implement compact work-tool styling from the UX tokens: neutral surfaces, restrained borders, semantic color only, no decorative gradients or AI-purple treatment.
  - [x] Keep the chat surface primary on desktop and mobile; support a desktop chat column with optional side-panel space and single-column mobile/tablet layout.
  - [x] Give the composer an accessible name, visible label, and reachable first-screen placement without covering content.
- [x] Add baseline tests and validation (AC: 1, 2, 3)
  - [x] Add tests that verify the root screen renders the chat UI and excludes forbidden v1 surfaces.
  - [x] Add tests or assertions for required seed directories/configuration where practical.
  - [x] Run lint, tests, and build before marking the story complete.

## Dev Notes

### Architecture Requirements

- Build a single Next.js App Router TypeScript app with React UI and server-side route handlers in the same repository. Do not split frontend and backend services for this story. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-2---Single-Next.js-prototype-shell`]
- Preserve hexagonal dependency direction from the first commit: UI and route handlers are adapters; application services own orchestration; domain owns shared types and ports; provider/filesystem details live behind adapters. For Story 1.1, seed the folders even if most services are placeholders. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-1---Hexagonal-dependency-direction`]
- Only server-side adapters may eventually import `@google/genai` or read `GEMINI_API_KEY`; browser code must not include Gemini credentials or direct provider calls. Story 1.1 should not add a Gemini browser dependency. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#AD-3---Server-only-Gemini-access`]
- Seed this structure: `app/`, `src/application/`, `src/domain/`, `src/adapters/`, `src/ui/`, `prompts/guard-rail/`, `prompts/validation/`, `prompts/workflow-instruction/`, `prompts/output-restriction/`, `knowledge-folders/default/`, and `.cache/knowledge-index/`. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#Structural-Seed`]
- The architecture stack names Node.js 24.15.0, Next.js 16.2.9, React 19.2.7, TypeScript 6.0.3, Tailwind CSS 4.3.2, `@google/genai` 2.10.0, `pdf-parse` 2.4.5, `mammoth` 1.12.0, `exceljs` 4.4.0, and `chokidar` 5.0.0. Install only what this story needs for the app shell and explicitly defer backend/parser/provider packages in completion notes if not installed yet. [Source: `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md#Stack`]

### UX Requirements

- The first viewport must be the usable chat surface. Do not create a marketing hero, onboarding wall, login/signup/profile/role selection flow, upload control, or folder picker. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Foundation`]
- Visual style should feel like an internal work tool: compact, dependable, verification-oriented, neutral surfaces, restrained corner radii, borders before shadows, no decorative gradients, no generic AI-purple surfaces. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md#Brand-&-Style`]
- Use the UX tokens as implementation guidance: base `#F7F8FA`, panel `#FFFFFF`, muted `#EEF2F6`, primary `#1F6FEB`, accent `#0F766E`, warning `#B45309`, danger `#B42318`, restrained radii from 4px to 8px, and system sans typography with zero letter spacing. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md#Colors`]
- Responsive behavior: `>=1024px` may reserve room for an optional reference/diagnostic side panel; `768px-1023px` uses a single column; `<768px` remains single-column with composer reachable and not covering content. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Responsive-&-Platform`]
- Accessibility floor: keyboard-usable page, composer accessible name such as "Ask a question about the configured knowledge folder.", readable contrast, and tap/click targets at least 44px by 44px. [Source: `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md#Accessibility-Floor`]

### Scope Boundaries

- This story establishes the app shell and first-screen chat UI only. It should not implement real question submission, session history, retrieval, ingestion, Gemini calls, prompt reload, references, validation, or runtime error behavior beyond harmless static/baseline UI placeholders. Later stories own those capabilities. [Source: `_bmad-output/planning-artifacts/epics.md#Epic-1-First-Screen-Grounded-Chat-Shell`]
- No prior implementation story exists; there are no previous-story code patterns to preserve.
- The repo currently contains planning artifacts and BMad metadata, not an existing application. New source files should follow the architecture seed rather than retrofitting an existing app.

### Testing Requirements

- Add automated tests for the first-screen contract: chat UI is present at `/`, and forbidden surfaces such as login, signup, profile, role selection, upload, and folder picker are absent.
- Add validation that the required seed folders exist where practical.
- Run the project test command, lint command, and production build command before setting status to `review`.

### References

- `_bmad-output/planning-artifacts/epics.md#Story-1.1-Open-First-Screen-Chat-Without-Authentication`
- `_bmad-output/planning-artifacts/prds/prd-ford-training-2026-06-30/prd.md#FR-1-Open-chat-access`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/ARCHITECTURE-SPINE.md`
- `_bmad-output/planning-artifacts/architecture/architecture-ford-training-2026-06-30/SOLUTION-DESIGN.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/DESIGN.md`
- `_bmad-output/planning-artifacts/ux-designs/ux-ford-training-2026-06-30/EXPERIENCE.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex

### Debug Log References

- 2026-06-30: Captured baseline commit `7642bb154fdb29e6af1feeb3633d1aee12ef1586`.
- 2026-06-30: Verified architecture app-shell dependency versions were available in npm.
- 2026-06-30: `npm test` passed with 2 files and 4 tests.
- 2026-06-30: `npm run lint` passed.
- 2026-06-30: `npm run build` passed with Next.js 16.2.9.
- 2026-06-30: `npm audit --audit-level=moderate` passed with 0 vulnerabilities after bumping Vitest and overriding transitive PostCSS.

### Completion Notes List

- Created the Next.js App Router TypeScript baseline with scripts for dev, build, lint, test, and start.
- Implemented a usable first-screen chat surface at `/` with compact work-tool styling, status strip, disabled empty composer, and responsive desktop/mobile layout.
- Seeded architecture folders for application/domain/adapters/UI, prompt layers, configured knowledge folder, and file-backed knowledge index placeholder.
- Added baseline domain response/reference types from the solution design to anchor future API work.
- Added tests for required seed folders and for the no-auth/no-forbidden-surfaces first-screen chat contract.
- Addressed review findings by removing implementation/future-story copy from the UI and enabling the composer submit button once text is present.
- Deferred backend-only architecture packages (`@google/genai`, parser adapters, `chokidar`) because Story 1.1 does not implement Gemini, ingestion, prompt reload, or server retrieval behavior.

### File List

- `.cache/knowledge-index/.gitkeep`
- `.gitignore`
- `_bmad-output/implementation-artifacts/1-1-open-first-screen-chat-without-authentication.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `app/globals.css`
- `app/layout.tsx`
- `app/page.tsx`
- `eslint.config.mjs`
- `knowledge-folders/default/.gitkeep`
- `next-env.d.ts`
- `next.config.ts`
- `package-lock.json`
- `package.json`
- `postcss.config.mjs`
- `prompts/guard-rail/.gitkeep`
- `prompts/output-restriction/.gitkeep`
- `prompts/validation/.gitkeep`
- `prompts/workflow-instruction/.gitkeep`
- `src/adapters/.gitkeep`
- `src/application/.gitkeep`
- `src/domain/ports.ts`
- `src/domain/types.ts`
- `src/ui/chat-shell.css`
- `src/ui/chat-shell.test.tsx`
- `src/ui/chat-shell.tsx`
- `tests/seed-structure.test.ts`
- `tsconfig.json`
- `vitest.config.ts`

## Change Log

- 2026-06-30: Story created with implementation context.
- 2026-06-30: Implemented app baseline and moved story to review.
- 2026-06-30: Addressed review findings and moved story to done.

## Senior Developer Review (AI)

Outcome: Approve

Review date: 2026-06-30

### Action Items

- [x] [Review][Patch] Remove future-story implementation copy from visible product UI.
- [x] [Review][Patch] Make the composer submit control become available when the user enters text.

### Notes

- Review fixes were applied and revalidated.
- Final checks: `npm test`, `npm run lint`, `npm run build`, and `npm audit --audit-level=moderate` passed.
