# Alerts Page — Design & UX Plan

> Status: planning only, no code changes yet.
> Scope: design the `/alerts` cockpit page where the user configures **where** ArpaBox sends notifications (channels) and **what** events trigger them (subscriptions).
> Sibling doc: [OPERATE_PAGE_DESIGN.md](./OPERATE_PAGE_DESIGN.md). Same tone: analysis first, code later.
> Related items in the queue: `TODO.md` → "Telegram/Discord alerts when signals are detected or positions are opened".

This document is **analysis-only**. It enumerates requirements, channels, events, UI, data model and open questions before any implementation. Nothing here is final until validated with the user.

---

## 1. Conceptual framing

### 1.1 What "Alerts" is

`Alerts` is the **outbound notification hub** of ArpaBox. It answers two questions independently:

1. **Channels** — through which transports do we deliver messages? (Telegram, Discord, Email, …)
2. **Subscriptions** — which internal events should we forward, with which filters? (signal detected, order opened, run finished, error…)

The page lives in the sidebar as a `notifications` (bell) icon and is accessible from anywhere.

### 1.2 What it is NOT

To keep boundaries clean, the page must avoid:

- In-app toast/snackbar UX (already covered by Material `MatSnackBar` inside individual pages).
- Strategy-level alerts inside Pine scripts (`alert()` in TradingView is a separate concern handled by TradingView itself).
- Logging / journal browsing (lives in `Logs`).
- Account credentials for brokers (lives in `Accounts`).

`Alerts` only deals with **outbound transports** and **event routing**.

### 1.3 Who emits alerts?

The events ArpaBox can notify on come from three runtimes already in place:

| Runtime | Examples of events |
|---------|--------------------|
| Tester / Backtest (`@arpabox/core/backtest`) | run started, run finished, run failed, summary metrics ready |
| Live engine on `Operate` (future, see `OPERATE_PAGE_DESIGN.md`) | signal detected, order placed, position opened/closed, SL/TP hit, trailing moved, broker error |
| Cockpit infrastructure | backend disconnected, MT5 terminal stopped, Python bridge down, new account flagged read-only |

The Alerts page is **transport-agnostic**: it does not care who emitted the event, only that an event arrived on a topic the user is subscribed to.

---

## 2. Channels (transports)

For each channel we list: setup cost, message format, secrets to store, rate limits, blockers.

### 2.1 Telegram (recommended MVP)

- **Setup**: user creates a bot via `@BotFather`, we store `botToken`. User starts a chat with the bot and we capture `chatId` (or group/channel id).
- **Auth**: single `botToken` (string). Sensitive — must be stored encrypted or in a credentials file out of git.
- **Message format**: HTML or MarkdownV2, supports inline buttons (out of scope for MVP).
- **Rate limits**: 30 msg/sec global, 1 msg/sec per chat. Trivial for our use.
- **Library**: `node-fetch` against `https://api.telegram.org/bot<token>/sendMessage` is enough; no SDK needed.
- **Pros**: free, instant, mobile push, group support, no email deliverability issues.
- **Cons**: requires a bot setup step (small UX friction).

### 2.2 Discord (recommended MVP)

- **Setup**: user creates a webhook on a channel, pastes URL. No OAuth.
- **Auth**: `webhookUrl` (string, contains the secret). Treat as sensitive.
- **Message format**: JSON with `content` + optional `embeds` (rich cards: title, color, fields).
- **Rate limits**: 30 msg/min per webhook. Comfortable.
- **Library**: plain `fetch` POST.
- **Pros**: zero-dependency, embed UX is great for trade cards.
- **Cons**: tied to a specific channel; one webhook per destination.

### 2.3 Email (defer to V2)

- **Setup**: SMTP host, port, user, password OR transactional API (Resend, SendGrid, Mailgun).
- **Auth**: SMTP credentials or API key.
- **Library**: `nodemailer` (SMTP) or HTTP for SaaS providers.
- **Pros**: universal, archivable.
- **Cons**: deliverability (SPF/DKIM/DMARC), spam folders, slower, harder to test, needs HTML templates. **Not worth it for MVP.**

### 2.4 WhatsApp (defer to V2)

- **Options**:
  - Official **WhatsApp Cloud API** (Meta) — requires business verification, phone number registration, message templates approved by Meta for any non-reply message within 24h. Heavy.
  - Twilio WhatsApp — same constraints, adds Twilio billing.
  - Unofficial libs (whatsapp-web.js) — fragile, ToS gray zone, **rejected**.
- **Cost**: paid per conversation.
- **Verdict**: **defer**. Document as future work, do not include in MVP.

### 2.5 Other candidates (briefly)

| Channel | Verdict | Reason |
|---------|---------|--------|
| Slack (incoming webhook) | Easy V2 | Same shape as Discord webhook. Add when a user asks. |
| Microsoft Teams (incoming webhook) | Easy V2 | Same. |
| SMS (Twilio, Vonage) | Defer | Paid, overkill vs Telegram. |
| Native OS push (Web Push, ntfy.sh) | Maybe V2 | `ntfy.sh` is interesting: free, self-host option, simple HTTP POST. Nice fallback. |
| Webhook (generic POST) | **Recommended V1.5** | Cheapest extensibility: lets the user pipe alerts into Zapier / n8n / their own server without us writing each integration. |
| In-app cockpit bell badge | Recommended MVP | Independent of external channels: a feed inside the app for events that happened while the cockpit was open. |

### 2.6 Channel matrix (proposed scope)

| Channel | MVP | V1.5 | V2 |
|---------|:---:|:----:|:--:|
| In-app feed (bell badge) | ✅ | | |
| Telegram | ✅ | | |
| Discord | ✅ | | |
| Generic webhook | | ✅ | |
| Slack | | ✅ | |
| Email (SMTP/Resend) | | | ✅ |
| WhatsApp Cloud API | | | ✅ |
| ntfy.sh / Web Push | | | ✅ |

---

## 3. Event catalog (what can be notified)

Events are grouped by category. Each event has: `id`, `category`, `severity`, default subscription state.

### 3.1 Strategy / signals

| Event id | Description | Default | Severity |
|----------|-------------|:-------:|----------|
| `signal.detected` | Engine detected a Signal A or B candidate | on | info |
| `signal.confirmed` | Signal validated by filters (sessions, MA500, structure) | on | info |
| `signal.rejected` | Signal discarded by a filter (with reason) | off | debug |
| `box.confirmed` | A box transitioned BUILDING → CONFIRMED | off | info |
| `box.broken` | A box was invalidated | off | info |

### 3.2 Orders & positions (live `Operate`)

| Event id | Description | Default | Severity |
|----------|-------------|:-------:|----------|
| `order.placed` | Order sent to broker | on | info |
| `order.filled` | Order executed (entry) | on | success |
| `order.rejected` | Broker rejected the order | on | error |
| `position.opened` | First fill on a multi-leg entry | on | success |
| `position.partial_tp` | Partial take profit hit | on | success |
| `position.sl_hit` | Stop loss hit | on | warning |
| `position.tp_hit` | Final TP hit | on | success |
| `position.trailing_moved` | Trailing SL advanced | off | debug |
| `position.closed` | Position fully closed (with R, PnL, %) | on | info |

### 3.3 Runs (Tester / Backtest)

| Event id | Description | Default | Severity |
|----------|-------------|:-------:|----------|
| `run.started` | Backtest/tester run started | off | info |
| `run.finished` | Run finished, summary attached | on | success |
| `run.failed` | Run aborted with error | on | error |

### 3.4 System / health

| Event id | Description | Default | Severity |
|----------|-------------|:-------:|----------|
| `system.backend_down` | Cockpit backend unreachable | on | error |
| `system.mt5_disconnected` | MT5 bridge lost | on | error |
| `system.account_readonly` | An enabled account became read-only | on | warning |
| `system.bridge_down` | Python MT5 bridge stopped responding | on | error |

### 3.5 Sessions (trading windows)

| Event id | Description | Default | Severity |
|----------|-------------|:-------:|----------|
| `session.london_open` | London session started (09:00 UTC) | off | info |
| `session.ny_open` | New York session started (15:30 UTC) | off | info |
| `session.window_close` | Configured trading window ended | off | info |

> Severity drives default channel routing (e.g. `error` always goes everywhere; `debug` is opt-in only).

---

## 4. UI / UX

### 4.1 Sidebar entry

- New nav item in `app.ts` `navItems`:
  - `icon: 'notifications'`
  - `label: 'Alerts'`
  - `route: '/alerts'`
- Bell shows a **red dot badge** when there are unread in-app feed entries (count from the in-app feed, not from external channels).
- On hover (collapsed sidebar) show tooltip `Alerts (N unread)`.

### 4.2 Page layout

The `/alerts` page is a **two-tab** view (Material `mat-tab-group`):

```
┌───────────────────────────────────────────────────────────────┐
│ Alerts                                              [Test all]│
├───────────────────────────────────────────────────────────────┤
│ [ Channels ] [ Subscriptions ] [ Feed ]                       │
├───────────────────────────────────────────────────────────────┤
│   <tab content>                                               │
└───────────────────────────────────────────────────────────────┘
```

#### Tab 1 — Channels

A list of configured destinations. Each row: icon, name, type (Telegram/Discord/…), status (✅ verified / ⚠ unverified / ⛔ failing), last delivery, toggle (enabled/disabled), actions (Test, Edit, Delete).

Top-right `+ Add channel` opens a dialog with a type selector:

- **Telegram** — fields: `name`, `botToken` (masked), `chatId`. Helper link "How to get a bot token". Button `Test`: sends "ArpaBox test message" and verifies HTTP 200.
- **Discord** — fields: `name`, `webhookUrl` (masked). Button `Test`: posts a small embed.
- **Webhook (generic)** *(V1.5)* — fields: `name`, `url`, optional `headers`, payload format (JSON template).
- **In-app** — already exists implicitly, not addable from UI; shown as a fixed first row, cannot be deleted.

Validation rules: cannot save without a successful `Test`. Failing channels auto-disable themselves after N consecutive failures (configurable, default 5).

#### Tab 2 — Subscriptions

Matrix of **events × channels**. Rows = events grouped by the categories in §3, collapsible. Columns = enabled channels + the `In-app` column. Cells = checkbox.

Top of tab:

- Severity threshold per channel (`info+`, `warning+`, `error only`) — quick filter that masks rows below the threshold.
- Quiet hours per channel (optional): "do not deliver between 22:00 and 08:00 local time, except `error`".
- Per-account scoping: a channel/subscription can be limited to specific accounts (chips: `eToro Demo`, `MT5 Real`, …). Default = all.

Each row also shows a small `ⓘ` with the event description and an example payload.

#### Tab 3 — Feed (in-app log)

Reverse-chronological list of every event the cockpit dispatched, regardless of whether external channels were enabled. Columns: timestamp, severity icon, event id, summary, channels delivered ("✅ telegram, ⛔ discord"), expand for full payload.

Filters: severity, category, account, search. Bulk action: `Mark all read` (clears the bell badge).

Persistence: feed lives in `logs/cockpit/alerts/<yyyy-mm-dd>.jsonl` (one line per event), cap last 30 days.

### 4.3 Flows

**A. First-time setup**

1. User clicks the bell.
2. Empty state: "No channels configured. Add Telegram or Discord to start receiving alerts." with two big buttons.
3. User picks Telegram → modal with token + chatId + helper link.
4. User clicks `Test` → success → `Save`.
5. App jumps to `Subscriptions` tab; defaults from §3 are pre-checked.

**B. Adding a second channel**

1. `Channels` tab → `+ Add channel` → Discord webhook.
2. Test, save.
3. New column appears in the subscriptions matrix; user ticks the events they want there.

**C. Trade fires in `Operate`**

1. Engine emits `position.opened`.
2. Backend AlertsService matches subscriptions, formats the message per channel, dispatches.
3. Failures recorded with retry (exponential backoff, max 3) before marking the channel as `failing`.
4. Feed gets a new row.
5. Sidebar bell badge increments if the user is not on `/alerts/feed`.

**D. Channel breaks**

1. 5 consecutive failures → channel auto-disabled, system event `system.channel_failing` emitted (which itself goes to surviving channels — careful with feedback loops, see §6).

---

## 5. Data model

### 5.1 Persistence location

Two files, alongside existing cockpit config:

- `arpabox.alerts.toml` — non-secret config (channels metadata, subscriptions, severity thresholds, quiet hours). Versioned-friendly but personal, so probably gitignored like `arpabox.local.toml`.
- `arpabox.credentials.toml` — extended with an `[alerts.channels.<id>]` section for tokens and webhook URLs. Already gitignored.

> Decision to confirm: keep secrets separate from the rest of the config? Aligning with the existing `arpabox.credentials.toml` convention says **yes**.

### 5.2 Shapes (TypeScript draft, illustrative only)

```ts
type ChannelType = 'inapp' | 'telegram' | 'discord' | 'webhook';

interface Channel {
  id: string;              // uuid
  type: ChannelType;
  name: string;            // user label
  enabled: boolean;
  status: 'unverified' | 'ok' | 'failing';
  lastDeliveryAt?: string; // iso
  lastError?: string;
  failureCount: number;
  // type-specific config lives in credentials file:
  //   telegram → { botToken, chatId }
  //   discord  → { webhookUrl }
  //   webhook  → { url, headers, template }
}

interface Subscription {
  eventId: string;         // e.g. 'position.opened'
  channelId: string;       // FK → Channel.id
  enabled: boolean;
  accounts?: string[];     // optional scoping
  minSeverity?: Severity;  // override channel default
}

interface ChannelSettings {
  channelId: string;
  severityThreshold: Severity; // 'info' | 'warning' | 'error' | 'success' | 'debug'
  quietHours?: { startUtc: string; endUtc: string; bypassErrors: boolean };
  retry: { maxAttempts: number; backoffMs: number };
}
```

### 5.3 Backend service

New module `cockpit/backend/src/alerts/`:

- `index.ts` — public `AlertsService` singleton.
- `channels/` — one file per transport (`telegram.ts`, `discord.ts`, `inapp.ts`, `webhook.ts`).
- `formatters.ts` — turns an internal event payload into the per-channel payload (text, embed, html…).
- `feed.ts` — append-only writer to `logs/cockpit/alerts/*.jsonl`.
- `bus.ts` — in-process `EventEmitter` other modules call: `alerts.emit('position.opened', payload)`.

Public emit API (the rest of the codebase only sees this):

```ts
alerts.emit({ id: 'position.opened', accountId, severity: 'success', payload: {...} });
```

### 5.4 REST endpoints (mirroring `accounts` / `config` style)

- `GET    /api/alerts/channels`
- `POST   /api/alerts/channels`
- `PATCH  /api/alerts/channels/:id`
- `DELETE /api/alerts/channels/:id`
- `POST   /api/alerts/channels/:id/test`
- `GET    /api/alerts/subscriptions`
- `PUT    /api/alerts/subscriptions` (replace whole matrix)
- `GET    /api/alerts/events` (catalog, static)
- `GET    /api/alerts/feed?since=&severity=&limit=`
- `POST   /api/alerts/feed/mark-read`

### 5.5 Frontend service

`cockpit/frontend/src/app/core/alerts.service.ts` — typed wrappers, signals for unread count + channel status, polling every 10s like `mt5-stream.service.ts`.

---

## 6. Security & failure handling

- **Secrets**: never return tokens/webhook URLs from `GET /channels`. Mask in responses (`bot***1234`). Editing requires re-entering the secret.
- **CSRF / auth**: cockpit is local-only today; if/when exposed, alerts endpoints must be auth-gated like the rest.
- **Feedback loops**: a `system.channel_failing` event for channel X must NOT be delivered to channel X. The dispatcher has to filter that explicitly. Same for `system.backend_down` — only deliverable through external channels, never in-app.
- **Backpressure**: cap dispatch queue length; if exceeded, drop `debug` first, then `info`. Always preserve `error`.
- **Idempotency**: include a stable `eventUid` so duplicate emits (retries from the engine) collapse to one delivery.
- **Logs**: log dispatch attempts with PII redacted (mask phone numbers, last-4 only of account ids).

---

## 7. Open questions (to resolve before coding)

1. **Scope for v1**: confirm MVP = `In-app + Telegram + Discord`, defer Email/WhatsApp/Webhook.
2. **Multi-user**: cockpit is single-user today. Are subscriptions personal (per OS user) or global to the install? Assumption: **global**, like other cockpit config.
3. **Account scoping**: do we need per-account subscriptions on day one, or is a single global matrix enough? Suggest: **global only for MVP**, add scoping in V1.5.
4. **Quiet hours**: needed for MVP or V1.5? Suggest: **V1.5**.
5. **Event source for `Operate`**: the live engine doesn't exist yet (Operate is gated). Should we ship Alerts now wired only to Tester/Backtest + system events, then plug Operate later? Suggest: **yes**, this is the safest order.
6. **In-app feed retention**: 30 days as JSONL OK, or do we want SQLite? JSONL is simpler and aligns with current `logs/` layout — go with JSONL.
7. **Telegram `chatId` discovery**: do we add a "wait for first message" helper, or leave it manual? Manual for MVP, helper later.
8. **i18n of message bodies**: per `english.instructions.md`, all messages stay in English unless explicitly localized. Confirm.
9. **Cooldown / dedupe per event**: should `signal.detected` collapse duplicates within N seconds for the same instrument? Probably yes — propose 30s window, configurable per event.

---

## 8. Suggested delivery slices

1. **Slice 1 — Skeleton & in-app feed**
   - Sidebar bell + `/alerts` shell with three empty tabs.
   - Backend `AlertsService` + `bus` + JSONL feed writer.
   - Wire 3 system events (`system.backend_down`, `system.mt5_disconnected`, `run.finished`).
   - In-app feed UI + unread badge.
2. **Slice 2 — Telegram channel**
   - CRUD + Test endpoint, secrets in `arpabox.credentials.toml`.
   - Dispatcher with retry/backoff and auto-disable.
3. **Slice 3 — Discord channel**
   - Same shape as Telegram, embed formatter.
4. **Slice 4 — Subscriptions matrix UI**
   - Matrix component, severity threshold, defaults from §3.
5. **Slice 5 — Hook strategy/run events**
   - Tester + Backtest emit `run.*`.
   - Strategy engine emits `signal.*` (behind a flag until validated).
6. **Slice 6 (later)** — Generic webhook channel, quiet hours, account scoping.
7. **Slice 7 (V2)** — Email, WhatsApp, ntfy.sh.

Each slice ends with a verification step: `arpabox` cockpit running, click `Test` on a channel, see message land; trigger an event, see feed entry + external delivery.

---

## 9. Decision checklist for the user

Before starting Slice 1, please confirm:

- [ si ] MVP transports: in-app + Telegram + Discord only?
- [ si ] Secrets in `arpabox.credentials.toml` under `[alerts.channels.*]`?
- [ si ] Global (single-user) subscriptions for MVP, no per-account scoping yet?
- [ si ] Default severity routing per §3 acceptable?
- [ si ] Defer quiet hours, email, WhatsApp, generic webhook?
- [ si ] Feed retention: 30 days JSONL?
- [ como ultimo item dentro del orden del sidebar ] Add `Alerts` nav item right after `Logs` in the sidebar order, or somewhere else?

Once these are signed off, this doc gets promoted from **planning** to **implementation spec** and Slice 1 can start.
