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
- `LANGFUSE_PROMPT_NAME` - optional; defaults to `ford-training-system-prompt`.
- `LANGFUSE_PROMPT_LABEL` - optional; defaults to `production`.

Do not commit `.env.local` or real API keys.

## Langfuse prompts

The chat route prefers a Langfuse text prompt when `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set. If Langfuse is not configured, or the prompt fetch fails, it falls back to the local `prompts/` folders.

Push the current local prompt layers to Langfuse with:

```bash
npm run prompts:push
```

This creates a new version of `LANGFUSE_PROMPT_NAME` and applies `LANGFUSE_PROMPT_LABEL`.

## Runtime assets

The chat API route uses the Node.js runtime and reads these server-side assets at runtime:

- `.cache/knowledge-index/index.json`
- `prompts/**/*`

`next.config.ts` explicitly includes those assets in the server trace for `/api/agent/chat`.
