# Deferred Work

## Deferred from: code review of 6-1-attach-image-to-chat-message-for-inline-gemini-analysis (2026-07-01)

- No server-side `recentMessages` count/size cap on multipart path — client trims to 20 but crafted POST can send unbounded history to Gemini; pre-existing issue on JSON path too
- MIME type check trusts client-supplied `Content-Type` — no magic bytes validation; attacker can label arbitrary binary as `image/jpeg`; Gemini is last line of defense
- `MAX_IMAGE_BYTES`/`ALLOWED_IMAGE_TYPES` constants duplicated between `route.ts` and `chat-shell.tsx` — if one diverges, client accepts what server rejects; shared constants module would fix
- `isChatRequest` permits empty-string `content` in `recentMessages` — inconsistent with question validation; low impact; pre-existing on JSON path

## Deferred from: code review of 5-3-add-incident-validation-instructions (2026-07-01)

- Binary grounded/ungrounded breaks on multi-ticket queries — system-level design decision; current system behavior is already binary via guard-rail; partial-grounding support requires multi-file changes; track for story 5.6 E2E verification

## Deferred from: code review of 5-6-verify-incident-use-case-questions-end-to-end (2026-07-01)

- `scripts/build-index.ts` markdown-only parser silently skips PDF/DOCX/image files if added to `knowledge-folders/default/`; current folder is markdown-only so no immediate impact; fix by importing `createSourceParser` from `src/adapters/parsers/` when multi-format support is needed

## Deferred from: code review of 5-4-add-incident-workflow-instructions (2026-07-01)

- Current-time dependency — determining "SLA at risk" or "SLA breached" for open tickets requires knowing the current timestamp; this is not grounded in retrieved incident files; architecture-level fix (inject current datetime into retrieval context)
- Partial ticket ID prefix matching (INC-10 vs INC-100 vs INC-1001) — retrieval layer concern; prompt cannot reliably enforce exact vs prefix matching
- Ticket with zero meaningful fields — extreme edge case; missing-field reporting partially covers; may revisit in story 5.6 E2E
- SLA target expressed as relative time ("72h from open") — computing absolute deadline from opened-at is borderline inference; may revisit in story 5.6
- False positive match via ticket ID referenced in another ticket's description — retrieval layer concern; not addressable at prompt level
- Ambiguous question scope ("Ford incidents") — broader system design; retrieval layer bounds scope via chunk count
- Multiple retrieved chunks representing different versions of same ticket — retrieval dedup concern; not addressable at prompt level
- SLA label variations across corpus files — "reproduce it accurately" already handles per-ticket; normalization requires corpus schema standardization
- No sequencing contract between guard-rail (generation-time) and validation (pre-return) layers — establishing inter-layer ordering rules is story 5.4 (workflow instructions) scope

## Deferred from: code review of 5-2-add-incident-guard-rail-instructions (2026-07-01)

- Sensitive data rule has no output filter — `incident-tracking.md` prohibits credential/PII reproduction but `chat-service.ts` validation has no post-generation output scanner; if LLM violates the rule the response reaches the user unchanged; requires adding PII/credential scanning to the validation layer
- No test coverage for incident guard rail + marker interaction — no test exercises the combined `01-insufficient-grounding.md` + `incident-tracking.md` rules against the `INSUFFICIENT_GROUNDING:` marker detection in `chat-service.ts`; Story 5.6 end-to-end verification should cover this
- "Non-public escalation procedures" undefined — `incident-tracking.md` prohibits reproducing "non-public escalation procedures" but the term has no definition; risk of over-restriction (hiding legitimate troubleshooting steps) or under-restriction; needs org-policy definition

## Deferred from: code review of 5-1-create-sample-incident-ticket-files-with-status-and-sla-outcomes (2026-07-01)

- Field label spacing — "Affected Service / Customer:" uses spaces around slash across all 8 incident files; minor parsing fragility
- Timeline `**HH:MM**` bold timestamps — each incident file has 9–15 timeline entries formatted as bold labels, creating spurious field tokens in the index
- SLA Outcome as prose — no short categorical token ("Met", "Breached") separated from prose qualifier; degrades categorical retrieval precision
- Corpus missing "Breached+Resolved" case — no ticket represents breach-then-eventually-resolved outcome; expand corpus in a later story if needed
- "Nearing Breach" vs "At Risk" threshold undefined — INC-0006 (90 min remaining) and INC-0007 (315 min remaining) use different labels with no documented threshold

## Deferred from: code review of 4-5-distinguish-grounded-unsupported-and-failed-answers (2026-07-01)

- `activeReference` stale focusKey on chat clear [`src/ui/chat-shell.tsx:283`] — pre-existing issue; if messages clear and refill with identical structure, activeReference may match a new message's focusKey causing wrong detail panel to open; clear activeReference when message array shrinks in setSessionMessages

## Deferred from: code review of 3-5-validate-answers-and-attempt-one-repair (2026-07-01)

- Redundant `.toLowerCase()` on constant REFUSAL_PREFIXES — trivial optimization, no behavior impact [`src/application/validation-service.ts:13`]
- Repair response marker check does not trim leading whitespace — Gemini unlikely to produce leading whitespace before marker [`src/application/chat-service.ts:94`]
- Repair prompt failure messages are generic — does not include the actual invalid Gemini text, reducing repair specificity [`src/application/chat-service.ts:86`]

## Deferred from: code review of 3-3-generate-grounded-answers-with-gemini-server-side (2026-07-01)

- Prompt injection via chunk text in context window [`src/application/chat-service.ts:20`] — internal files only; prototype scope; sanitize when user-contributed content enters knowledge base

## Deferred from: code review of 3-4-return-safe-unsupported-answers (2026-07-01)

- Untrusted LLM output in `insufficient_grounding` message — no sanitization/length cap [`src/application/chat-service.ts:72`] — sanitization belongs at API/UI layer (story 3.6), not service layer
- Empty string Gemini response unhandled — returns blank answer [`src/application/chat-service.ts:72`] — pre-existing pattern; Gemini SDK returns `ok: false` for safety-blocked responses; handle when pattern confirmed in prod
- Empty Gemini response treated as success [`src/application/chat-service.ts:48`] — story 3.5 (AnswerValidator) handles answer quality validation
- `promptLayerCount` missing from success log [`src/application/chat-service.ts:52`] — explicitly deferred in dev notes; `LoadPromptsResult` doesn't expose layerCount
- `geminiResult` error object forwarded without credential check — adapter responsibility; current `gemini-adapter.ts` implementation is safe; revisit if adapter is swapped

## Deferred from: code review of 3-2-load-prompt-layers-in-deterministic-order (2026-07-01)

- Non-Error fallback `"prompt load failed"` loses folder name [`src/application/prompt-service.ts:21`] — Node.js fs always throws Error; unreachable path in practice
- No symlink/path validation in prompt adapter [`src/adapters/prompts/prompt-file-adapter.ts:25-31`] — prototype; prompts dir is dev-controlled, not user input; add realpath guard when security hardening is prioritized

## Deferred from: code review of 3-1-retrieve-relevant-source-chunks-for-a-question (2026-07-01)

- No runtime schema validation on `JSON.parse` cast [`src/adapters/index/json-index-reader.ts:12`] — prototype trust model; add Zod/schema validation when production hardening is prioritized
- Naive substring matching lacks word-boundary tokenization: "cat" matches "category" [`src/application/retrieval-service.ts:30`] — intentional per architecture; vector DB explicitly deferred in ARCHITECTURE-SPINE.md
- Negative `topK` silently returns wrong slice count [`src/application/retrieval-service.ts:15`] — internal API only in v1; clamp when topK becomes user-configurable

## Deferred from: code review of 2-6-build-index-status-and-privacy-limited-operational-logs (2026-07-01)

- `generatedAt` in `indexing_complete` log metadata is redundant with the index field [`indexing-service.ts:72`] — minor cosmetic; remove if log verbosity becomes a concern
- Gemini and filesystem failure scenarios not explicitly separated in test suite — covered by existing try-catch pattern; add dedicated test scenarios when Gemini integration is exercised end-to-end

## Deferred from: code review of 2-5-ingest-image-sources-with-gemini-descriptors (2026-07-01)

- No file-size guard before `fs.readFile` on image files [`image-parser.ts:31`] — pre-existing pattern across all parsers; add configurable max-bytes limit when performance budgets are defined

## Deferred from: code review of 2-4-create-server-side-gemini-adapter-foundation (2026-07-01)

- Buffer size guard before base64 conversion of large images [`gemini-adapter.ts:35`] — story 2.5 concern; add configurable max-bytes limit when image ingestion is implemented
- Stale apiKey in closure — no key rotation path [`gemini-adapter.ts:44`] — v1 defers key rotation; revisit if hot-reload or multi-tenant scenarios emerge
- GEMINI_MODEL env var no format validation [`gemini-config.ts:17`] — low risk in v1; add trim + non-empty check when model aliasing is needed
- Prompt parameter no validation — empty/oversized prompts reach SDK unchecked — callers own input validation in v1; add boundary checks in answer-generation story
- `response.text ?? ""` silent fallback — no operational diagnostic for null/empty Gemini response — intentional for now; add metric when observability story is implemented

## Deferred from: code review of 2-3-ingest-pdf-word-and-excel-sources (2026-07-01)

- PDF no file-size guard before full memory load — valid concern but outside story 2.3 scope; add configurable size threshold when performance budgets are defined
- Password-protected PDF no special handling — not in AC; add in a future story if user feedback indicates common case
- try/finally parser.destroy() can throw secondary error — pedantic safety; revisit if pdf-parse upgrade changes destroy() contract
- chunkId padStart(4) soft limit at 9999 chunks per source — not realistic for current use case; widen if large documents are ingested
- PDF page num possibly 0-indexed from pdf-parse — low impact; verify and fix when page-level navigation is implemented
- .text extension may match non-document system files — pre-existing from story 2.2; revisit extension allowlist policy in a dedicated scanner story
