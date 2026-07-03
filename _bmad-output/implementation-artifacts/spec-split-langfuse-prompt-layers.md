---
title: 'Split Langfuse Prompt Layers'
type: 'feature'
created: '2026-07-03'
status: 'done'
route: 'one-shot'
---

# Split Langfuse Prompt Layers

## Intent

**Problem:** Langfuse Prompt Management initially pushed and loaded one composed prompt, but the project has four independently managed prompt layers: guard rail, validation, workflow instruction, and output restriction.

**Approach:** Preserve the existing local layer order as a shared constant, load four Langfuse text prompts in that order at runtime, and update the push script to create one Langfuse prompt version per local layer.

## Suggested Review Order

**Layer Contract**

- Shared layer order keeps local, Langfuse, and push behavior aligned.
  [`prompt-file-adapter.ts:5`](../../src/adapters/prompts/prompt-file-adapter.ts#L5)

- Local prompt reading now exposes named layer content for reuse.
  [`prompt-file-adapter.ts:10`](../../src/adapters/prompts/prompt-file-adapter.ts#L10)

**Runtime Loading**

- Langfuse adapter fetches each prompt layer and composes in order.
  [`langfuse-prompt-adapter.ts:29`](../../src/adapters/prompts/langfuse-prompt-adapter.ts#L29)

- Configured loader maps env prompt names to the four layers.
  [`configured-prompt-loader.ts:38`](../../src/adapters/prompts/configured-prompt-loader.ts#L38)

**Prompt Publishing**

- Push script resolves four prompt names instead of one composed name.
  [`push-langfuse-prompt.ts:34`](../../scripts/push-langfuse-prompt.ts#L34)

- Each non-empty local layer creates its own Langfuse prompt version.
  [`push-langfuse-prompt.ts:59`](../../scripts/push-langfuse-prompt.ts#L59)

**Operator Setup**

- Example env now exposes all four prompt names.
  [`.env.example:10`](../../.env.example#L10)

- Vercel docs explain the four prompt objects and load order.
  [`vercel-deployment.md:33`](../../docs/vercel-deployment.md#L33)

**Coverage**

- Adapter test verifies all four Langfuse prompts are loaded in order.
  [`langfuse-prompt-adapter.test.ts:5`](../../src/adapters/prompts/langfuse-prompt-adapter.test.ts#L5)

- Configured loader test verifies four-layer Langfuse success logging.
  [`configured-prompt-loader.test.ts:31`](../../src/adapters/prompts/configured-prompt-loader.test.ts#L31)

## Verification

**Commands:**
- `npm.cmd test` -- passed: 24 files, 219 tests passed, 1 skipped.
- `npm.cmd run build` -- passed: knowledge index built, Next production build completed.
- `npm.cmd run lint` -- passed with 2 existing UI image warnings and no errors.

## Review Notes

- Patch findings applied: corrected the Langfuse prompt model from one composed prompt to four independently managed prompt layers.
- Deferred findings: existing UI `<img>` lint warnings and the existing Turbopack NFT warning remain outside this change.
- Rejected findings: no blocking issue remained after test/build verification.
