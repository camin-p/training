---
title: 'Fix Chat Shell Server Snapshot'
type: 'bugfix'
created: '2026-07-01'
status: 'done'
route: 'one-shot'
context: []
---

# Fix Chat Shell Server Snapshot

## Intent

**Problem:** Next.js reported that `getServerSnapshot` should be cached because the chat shell passed an inline function returning a new empty array to `useSyncExternalStore`, which can trigger an infinite render loop warning.

**Approach:** Replace the inline server snapshot with a stable function that returns a shared empty array, and keep the session-storage fallback snapshot stable when storage reads fail.

## Suggested Review Order

1. `../../../src/ui/chat-shell.tsx` -- verify `useSyncExternalStore` now receives `getServerSessionSnapshot` and that all no-history/fallback paths reuse cached snapshot references.
2. `../../../src/ui/chat-shell.test.tsx` -- verify regression coverage checks for a stable server snapshot and rejects the prior inline `() => []` pattern.

## Verification

**Commands:**
- `npm test` -- expected: all Vitest tests pass.
- `npm run lint` -- expected: ESLint passes.
- `npm run build` -- expected: Next.js production build succeeds without the snapshot warning.
