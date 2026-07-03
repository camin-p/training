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

Do not commit `.env.local` or real API keys.

## Runtime assets

The chat API route uses the Node.js runtime and reads these server-side assets at runtime:

- `.cache/knowledge-index/index.json`
- `prompts/**/*`

`next.config.ts` explicitly includes those assets in the server trace for `/api/agent/chat`.
