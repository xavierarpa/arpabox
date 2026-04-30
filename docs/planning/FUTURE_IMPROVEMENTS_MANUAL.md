# Future Improvements — Implementation Manual

This document captures **deferred work** that is intentionally not in `TODO.md`'s active queue. It exists so a future Copilot prompt (or human contributor) can pick up any item with full context — no archeology needed.

> Do **not** start any of these without an explicit prompt from the user. If asked, follow the relevant section below.

## Telegram / Discord alerts when signals are detected or positions are opened

### Why it's deferred
Notifications add operational cost (bot tokens, rate limits, secret handling) and are not on the critical path for ArpaBox profitability. They should be added once the strategy is consistently profitable on demo and the user is monitoring multiple accounts.

### Recommended approach

**Architecture**: a single notifier service injected into `packages/core/src/execution/` `*ManagerBase` lifecycle hooks and into `packages/core/src/strategy/` signal emission.

**Integration points**:
1. **Signal-detected** — fire from each strategy engine (`BoxEngine`, `BubbleEngine`, `StructureEngine`) when a Signal A or Signal B is confirmed. Pass `{ symbol, timeframe, side, price, score, sessionId }`.
2. **Position-opened** — fire from `*ManagerBase.openTrade()` after broker confirmation. Pass `{ symbol, side, entry, sl, tp, lot, accountId }`.
3. **Position-closed** (suggested addition) — fire on close with realized PnL, so the user gets one notification per trade lifecycle.

**Service shape**:

```ts
// packages/core/src/notify/notifier.ts
export interface NotificationPayload {
  kind: 'signal' | 'position-opened' | 'position-closed';
  text: string;            // pre-formatted, ready to send
  meta: Record<string, unknown>;
}
export interface NotifierTransport {
  send(payload: NotificationPayload): Promise<void>;
}
export class Notifier {
  constructor(private transports: NotifierTransport[]) {}
  async emit(p: NotificationPayload) { /* fan out, swallow per-transport errors */ }
}
```

**Transports**:
- `TelegramTransport` — `https://api.telegram.org/bot<token>/sendMessage` with `chat_id`. ~5 lines of fetch.
- `DiscordTransport` — incoming webhook URL. POST `{ content: text }`. ~3 lines.

**Configuration**: read from `arpabox.credentials.toml` (per privacy-local-data instructions — never tracked):

```toml
[notify.telegram]
bot_token = "..."
chat_id = "..."

[notify.discord]
webhook_url = "https://discord.com/api/webhooks/..."
```

**Wiring**: a single factory `createNotifier(creds)` returns a `Notifier` with whichever transports have credentials. Strategy engines and execution managers receive the notifier via constructor injection (alongside the existing `Logger`).

**Rate-limit considerations**:
- Telegram: 30 msg/sec per bot, 1 msg/sec per chat. Batch noisy signal channels with a 5s coalescing window.
- Discord webhooks: 30/min. Same coalescing applies.
- Always wrap `transport.send()` in `try/catch` and log failures via `logger.warn` — never crash trading on a notification failure.

### Files to touch

- `arpabox.credentials.toml` (user adds locally)
- `packages/core/src/notify/notifier.ts` (new)
- `packages/core/src/notify/telegram.ts` (new)
- `packages/core/src/notify/discord.ts` (new)
- `packages/core/src/notify/index.ts` (new — exports `createNotifier`)
- `packages/core/src/strategy/{box,bubble,structure}-engine.ts` — emit signal events
- `packages/core/src/execution/manager-base.ts` — emit open/close events
- `packages/{etoro,metatrader5,tradingview}/src/execution.ts` — pass notifier through if a per-platform wrapper exists
- `cli/src/index.ts` and `cockpit/backend/src/index.ts` — instantiate notifier from credentials and inject into trading managers

### Testing

1. Add `packages/core/test/notify.test.ts` with a fake transport that records calls.
2. Manual: send a synthetic signal in CLI (`arpabox` → simulator) and verify a Telegram message arrives.
3. Failure injection: revoke the bot token, confirm trading continues uninterrupted (only a `WARN` log).

### Privacy / security

- Do NOT log tokens or webhook URLs to `logs/`.
- Do NOT include user names or account IDs in notification text by default — make it opt-in via `[notify] include_account_id = false`.
- Never echo `chat_id` to stdout in CLI flows.

---

## Trade Viewer Pine — heavy items deferred

These were on the original TODO under "Trade Viewer Pine remaining polish" but are larger architectural changes than the surface bug-fix scope. Implement only if user prioritizes it.

### Web Worker evaluation for long series
- Move `pine-runtime.ts` evaluation into a Web Worker (`cockpit/frontend/src/app/pages/logs/trade-viewer/pine.worker.ts`).
- Communication: post `{ src, ohlcv, options }` → worker returns `{ plots, errors, perfMs }`.
- Reason to defer: requires reworking `PineSession` ownership + adding worker bundling config (`@angular-devkit/build-angular` supports `web-worker` loader natively in Angular 21).

### Centralised `PineSession` service
- Currently each Trade Viewer instance owns its own runtime state. Centralising in an Angular service lets multiple panels share compiled code.
- Implementation hint: `@Injectable({ providedIn: 'root' })` service holding a `Map<string, PineSession>` keyed by script hash. Use signals for reactivity.

### Source-map-based Pine line in evaluation errors
- The transpiled JS already loses the original Pine line numbers. Generate a source map during `pines2pine`/`pine2js` conversion (`packages/tools/src/pine2js/`).
- Surface the original Pine line in the error overlay rendered in `trade-viewer.component.ts`.

### `bgcolor` / `barcolor` / `fill` / arrowhead primitives
- Implement in `pine-runtime.ts` as draw commands.
- `fill`: needs two line series + a closed path on the chart canvas — coordinate with whatever charting lib the trade viewer uses (lightweight-charts? custom canvas?). Read `cockpit/frontend/src/app/pages/logs/trade-viewer/` to confirm.

### Label-style tails
- Pine labels support `label.style_label_down`, `_up`, `_left`, `_right`, etc., which render with a small arrow tail pointing back at the anchor bar. Currently `pine-runtime.ts` ignores the tail when rendering. Add tail rendering to the label draw routine.

---

## Trade Viewer live ticks integration

### Why it's deferred
Requires plumbing the existing `cockpit/frontend/src/app/core/mt5-stream.service.ts` SSE stream into the Trade Viewer panel and overlaying bid/ask on the in-progress candle. The MT5 stream service exists; the Trade Viewer just doesn't subscribe.

### Recommended approach

1. **Bind a Trade Viewer session to an MT5 account** — currently the viewer only loads from JSON logs. Add a "Live mode" toggle that calls `mt5StreamService.subscribe(accountId, symbol, timeframe)`.
2. **Overlay rendering** — extend the chart component to accept a `liveTick` signal `{ bid, ask, ts }` and render a horizontal dashed line at bid (and dotted at ask) only on the rightmost in-progress candle.
3. **Backpressure** — the SSE stream emits ~5-10 ticks/sec. Throttle to 5fps render via `auditTime(200)` from RxJS or signal `effect` with a manual debounce.
4. **Cleanup** — unsubscribe on viewer close to avoid orphan connections.

### Files to touch
- `cockpit/frontend/src/app/pages/logs/trade-viewer/trade-viewer.component.ts`
- `cockpit/frontend/src/app/core/mt5-stream.service.ts` (verify subscription API)
- New small component for the Live Mode toggle

### Testing
- Open Trade Viewer with a live MT5 account, verify dashed bid line moves with prices.
- Simulate disconnect (kill EA) → verify line freezes and a warning badge appears.

---

## Update protocol

When a future Copilot agent implements one of the items above:

1. Move the implemented section out of this manual.
2. Verify everything builds (`cd cockpit/backend; npx tsc --noEmit`, frontend, packages).
3. Add a short note to `docs/MIGRATION.md` describing the new capability.
4. Do **not** add a TODO bullet for it — finished work doesn't need tracking.
