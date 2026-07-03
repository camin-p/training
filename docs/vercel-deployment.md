# Vercel Deployment

## Project settings

- Framework Preset: Next.js
- Build Command: `npm run build`
- Install Command: Vercel default
- Output Directory: Vercel default

The build command runs `npm run index:build` before `next build` so the deployment includes a fresh knowledge index.

## Environment variables

Set these in Vercel Project Settings > Environment Variables:

- `GEMINI_API_KEY` - required for chat answers.
- `GEMINI_MODEL` - optional; defaults to `gemini-2.5-flash`.
- `LANGFUSE_PUBLIC_KEY` - optional; enables Langfuse Prompt Management when paired with `LANGFUSE_SECRET_KEY`.
- `LANGFUSE_SECRET_KEY` - optional; keep secret in Vercel only.
- `LANGFUSE_BASE_URL` - optional; defaults to Langfuse Cloud when unset by the SDK.
- `LANGFUSE_GUARD_RAIL_PROMPT_NAME` - optional; defaults to `ford-training-guard-rail`.
- `LANGFUSE_VALIDATION_PROMPT_NAME` - optional; defaults to `ford-training-validation`.
- `LANGFUSE_WORKFLOW_INSTRUCTION_PROMPT_NAME` - optional; defaults to `ford-training-workflow-instruction`.
- `LANGFUSE_OUTPUT_RESTRICTION_PROMPT_NAME` - optional; defaults to `ford-training-output-restriction`.
- `LANGFUSE_PROMPT_LABEL` - optional; defaults to `production`.
- `LANGFUSE_TRACING_ENABLED` - optional; defaults to enabled when Langfuse keys are set. Use `false` to disable tracing.
- `LANGFUSE_EXPORT_MODE` - optional; defaults to `immediate`, which is safer for serverless functions.

Do not commit `.env.local` or real API keys.

## Langfuse prompts

The chat route prefers four Langfuse text prompts when `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set. It loads them in the same order as the local folders:

1. `guard-rail`
2. `validation`
3. `workflow-instruction`
4. `output-restriction`

If Langfuse is not configured, or any prompt fetch fails, it falls back to the local `prompts/` folders.

Push the current local prompt layers to Langfuse with:

```bash
npm run prompts:push
```

This creates new versions of all four configured Langfuse prompt names and applies `LANGFUSE_PROMPT_LABEL`.

## Langfuse tracing

The chat route creates a Langfuse trace per valid chat request when Langfuse keys are configured. It records sanitized metadata for:

- request shape: question length, recent message count, image presence
- retrieval: topK and retrieved chunk count
- prompt loading: reload state and Langfuse/local fallback events
- Gemini generations: model, prompt kind, character counts, and error code
- validation and repair: pass/fail counts

The trace intentionally avoids storing full prompts, full source excerpts, API keys, or user questions. Vercel requests schedule a Langfuse flush with Next.js `after()` so spans are sent after the response completes.

## Runtime assets

The chat API route uses the Node.js runtime and reads these server-side assets at runtime:

- `.cache/knowledge-index/index.json`
- `prompts/**/*`

`next.config.ts` explicitly includes those assets in the server trace for `/api/agent/chat`.
