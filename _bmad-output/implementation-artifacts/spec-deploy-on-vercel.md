---
title: 'Deploy on Vercel'
type: 'chore'
created: '2026-07-03'
status: 'done'
route: 'one-shot'
---

# Deploy on Vercel

## Intent

**Problem:** The Next.js app could build locally, but Vercel deployment was missing explicit project config, required environment guidance, and runtime asset tracing for the server-side chat route.

**Approach:** Add Vercel configuration, make the production build regenerate the knowledge index before `next build`, include runtime prompt/index assets in the Next server trace, and document required Vercel environment variables.

## Suggested Review Order

**Deployment Build**

- Build regenerates the knowledge index before Next packages the app.
  [`package.json:7`](../../package.json#L7)

- Vercel uses the same build command and Next.js preset explicitly.
  [`vercel.json:3`](../../vercel.json#L3)

**Runtime Packaging**

- Server trace includes generated index and prompt folders for chat.
  [`next.config.ts:5`](../../next.config.ts#L5)

- Chat route stays on Node.js for filesystem, Buffer, and SDK usage.
  [`route.ts:11`](../../app/api/agent/chat/route.ts#L11)

- Runtime file roots are intentionally scoped from project root.
  [`json-index-reader.ts:7`](../../src/adapters/index/json-index-reader.ts#L7)

- Prompt folder root remains configurable while avoiding broad trace inference.
  [`prompt-file-adapter.ts:9`](../../src/adapters/prompts/prompt-file-adapter.ts#L9)

**Operator Setup**

- Environment template shows required and optional Gemini variables.
  [`.env.example:1`](../../.env.example#L1)

- Deployment notes capture Vercel settings and runtime assets.
  [`vercel-deployment.md:1`](../../docs/vercel-deployment.md#L1)

**Generated Metadata**

- Next build refreshed the generated route type reference.
  [`next-env.d.ts:3`](../../next-env.d.ts#L3)

## Verification

**Commands:**
- `npm.cmd test` -- passed: 22 files, 214 tests passed, 1 skipped.
- `npm.cmd run build` -- passed: knowledge index built, Next production build completed.
- `npm.cmd run lint` -- passed with 3 existing warnings and no errors.

## Review Notes

- Patch findings applied: added deployment docs after noticing env/setup was otherwise implicit.
- Deferred findings: existing lint warnings in `app/api/agent/chat/route.ts` and `src/ui/chat-shell.tsx`; they predate the Vercel deploy change and are outside this scope.
- Rejected findings: no blocking deploy issues found after build/test verification. Next/Turbopack still emits a non-fatal NFT tracing warning for the prompt adapter, while the build succeeds and `outputFileTracingIncludes` follows the documented route-glob pattern.
