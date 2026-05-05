# TODO ArpaBox

Only items still pending. Everything that was checked in the previous Operate
audit (Block A polish, Block B engine, Block C frontend follow-ups, Block D
enablers) shipped on 2026-05-05.

## Operate — eToro live trading (deferred)

eToro live trading is explicitly **not supported** today.
`cockpit/backend/src/operate/adapters/etoro.ts` returns a clear
"not yet supported" error from `getCapabilities` / `start` so users cannot
accidentally point a real eToro account at Operate. Implement the following
when a dedicated test harness exists:

- [ ] `EtoroOrderRouter` reusing `packages/etoro` order manager, with
      explicit refusal when `readonly === true` (re-checked at heartbeat).
- [ ] `EtoroQuoteSource` polling `/instruments/<ids>/rates` at 1 s and
      pushing synthetic ticks to the aggregator.
- [ ] Token-rotation handler: on 401 → `status = 'paused'` with
      `lastError = { code: 'token-expired', … }`, no flatten, no retry storm.
