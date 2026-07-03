---
title: 'Add Langfuse Prompt Management'
type: 'feature'
created: '2026-07-03'
status: 'done'
route: 'plan-code-review'
---

# Add Langfuse Prompt Management

## Intent

**Problem:** Prompt behavior was managed only through local `prompts/` files, making production prompt updates require code changes and redeploys.

**Approach:** Add Langfuse Prompt Management as the preferred runtime prompt source when Langfuse credentials are configured, keep local file prompts as a safe fallback, and provide a script to push the current local prompt layers into Langfuse as a managed text prompt.

## Suggested Review Order

**Runtime Prompt Loading**

- The chat route now reuses a configured prompt loader per server instance.
  [`route.ts:33`](../../app/api/agent/chat/route.ts#L33)

- Langfuse is selected only when both required credentials exist.
  [`configured-prompt-loader.ts:30`](../../src/adapters/prompts/configured-prompt-loader.ts#L30)

- Langfuse failures fall back to local prompt files with sanitized logs.
  [`configured-prompt-loader.ts:58`](../../src/adapters/prompts/configured-prompt-loader.ts#L58)

- The adapter fetches a Langfuse text prompt and compiles it for Gemini.
  [`langfuse-prompt-adapter.ts:27`](../../src/adapters/prompts/langfuse-prompt-adapter.ts#L27)

**Prompt Migration**

- The push script reads local env files before creating a prompt version.
  [`push-langfuse-prompt.ts:9`](../../scripts/push-langfuse-prompt.ts#L9)

- Current local prompt layers can be pushed with one npm script.
  [`package.json:12`](../../package.json#L12)

**Operator Setup**

- Langfuse env variables are documented for local and Vercel setup.
  [`.env.example:5`](../../.env.example#L5)

- Deployment docs explain fallback behavior and prompt publishing.
  [`vercel-deployment.md:26`](../../docs/vercel-deployment.md#L26)

**Coverage**

- Configured loader tests cover absent credentials, success, and fallback.
  [`configured-prompt-loader.test.ts:16`](../../src/adapters/prompts/configured-prompt-loader.test.ts#L16)

- Langfuse adapter test verifies fetch options and compiled output.
  [`langfuse-prompt-adapter.test.ts:5`](../../src/adapters/prompts/langfuse-prompt-adapter.test.ts#L5)

## Verification

**Commands:**
- `npm.cmd test` -- passed: 24 files, 218 tests passed, 1 skipped.
- `npm.cmd run build` -- passed: knowledge index built, Next production build completed.
- `npm.cmd run lint` -- passed with 3 existing warnings and no errors.

## Review Notes

- Patch findings applied: reused a singleton prompt loader so the Langfuse SDK cache is not recreated on every request.
- Deferred findings: existing lint warnings in the chat route and image rendering remain outside this change.
- Rejected findings: no blocking Langfuse integration issue remained after test/build verification. The existing Turbopack NFT warning persists because local file prompts remain as fallback runtime assets.
