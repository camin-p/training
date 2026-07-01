# Deferred Work

## Deferred from: code review of 2-3-ingest-pdf-word-and-excel-sources (2026-07-01)

- PDF no file-size guard before full memory load — valid concern but outside story 2.3 scope; add configurable size threshold when performance budgets are defined
- Password-protected PDF no special handling — not in AC; add in a future story if user feedback indicates common case
- try/finally parser.destroy() can throw secondary error — pedantic safety; revisit if pdf-parse upgrade changes destroy() contract
- chunkId padStart(4) soft limit at 9999 chunks per source — not realistic for current use case; widen if large documents are ingested
- PDF page num possibly 0-indexed from pdf-parse — low impact; verify and fix when page-level navigation is implemented
- .text extension may match non-document system files — pre-existing from story 2.2; revisit extension allowlist policy in a dedicated scanner story
