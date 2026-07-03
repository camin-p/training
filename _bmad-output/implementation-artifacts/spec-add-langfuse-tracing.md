---
title: 'Add Langfuse Tracing'
type: 'feature'
created: '2026-07-03'
status: 'done'
route: 'plan-code-review'
---

# Add Langfuse Tracing

## Intent

**Problem:** Prompt management was in Langfuse, but production chat failures still required coarse server log debugging and did not expose RAG step timing or model-call outcomes in Langfuse.

**Approach:** Add Langfuse tracing around the chat RAG pipeline with sanitized observations for request shape, retrieval, prompt loading, Gemini generation, validation, repair, and config failures. Flush traces safely in Vercel via `after()` while preserving unit-test and local fallback behavior.

## Suggested Review Order

**Trace Runtime**

- Langfuse OTEL runtime starts only when Langfuse keys and tracing are enabled.
  [`tracer.ts:19`](../../src/adapters/langfuse/tracer.ts#L19)

- The tracer bridge hides SDK overload complexity behind a small app port.
  [`tracer.ts:66`](../../src/adapters/langfuse/tracer.ts#L66)

- Trace types are explicit and scoped to chat pipeline needs.
  [`ports.ts:54`](../../src/domain/ports.ts#L54)

**Route Boundary**

- The chat route creates one root trace per valid chat request.
  [`route.ts:192`](../../app/api/agent/chat/route.ts#L192)

- Gemini config failures are traced before returning a server error.
  [`route.ts:164`](../../app/api/agent/chat/route.ts#L164)

- Vercel flush uses `after()` and falls back for direct unit-test calls.
  [`route.ts:45`](../../app/api/agent/chat/route.ts#L45)

**RAG Pipeline Observations**

- Image pre-analysis is traced as a generation without storing image bytes.
  [`chat-service.ts:73`](../../src/application/chat-service.ts#L73)

- Retrieval captures topK and retrieved count without source excerpts.
  [`chat-service.ts:122`](../../src/application/chat-service.ts#L122)

- Prompt load records reload state without prompt text.
  [`chat-service.ts:157`](../../src/application/chat-service.ts#L157)

- Gemini answer and repair calls record model, prompt kind, counts, and errors.
  [`chat-service.ts:188`](../../src/application/chat-service.ts#L188)

- Validation and repair validation are guardrail observations.
  [`chat-service.ts:230`](../../src/application/chat-service.ts#L230)

**Operator Setup**

- Tracing env flags are visible in local examples.
  [`.env.example:15`](../../.env.example#L15)

- Vercel docs explain sanitized trace contents and serverless flush.
  [`vercel-deployment.md:40`](../../docs/vercel-deployment.md#L40)

**Coverage**

- Route tests mock tracing so handlers stay isolated from Langfuse.
  [`route.test.ts:69`](../../app/api/agent/chat/route.test.ts#L69)

- Service test asserts trace metadata excludes full prompt and source text.
  [`chat-service.test.ts:628`](../../src/application/chat-service.test.ts#L628)

## Verification

**Commands:**
- `npm.cmd test` -- passed: 24 files, 219 tests passed, 1 skipped.
- `npm.cmd run lint` -- passed with 2 existing UI image warnings and no errors.
- `npm.cmd run build` -- passed: knowledge index built, Next production build completed.

## Review Notes

- Patch findings applied: added a test-only fallback for `after()` because direct handler unit tests do not run inside a Next request scope.
- Deferred findings: existing UI `<img>` lint warnings and the existing Turbopack NFT warning from fallback prompt files remain outside this change.
- Rejected findings: no blocking tracing issue remained after test/build verification.
