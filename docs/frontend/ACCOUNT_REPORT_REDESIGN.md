# Account Report Viewer — Redesign Plan

Page: `cockpit/frontend/src/app/pages/logs/account-report/account-report.component.ts`
Backend builders: `cockpit/backend/src/api/accounts.ts` (`buildMt5AccountReport`, `buildEtoroAccountReport`)
Sample data: `logs/mt5/account/2026-04-27_120614_demo_274ac072/`

## Why
Current viewer shows: header + 8 generic cards + risk panel + tables. Issues:
- No account context (server, currency, leverage, balance vs equity, margin, free margin, margin level, profit) — these fields are fetched by the bridge but **never persisted** in `Mt5AccountReport`.
- Wall of cards/tables, no charts.
- Tables miss valuable columns: TP, swap/fees, age, close reason, duration.
- No "Download JSON" / "Refresh" actions.
- Layout doesn't scale: looks the same with 0 positions or 50 positions.

## Data inventory

### Persisted today (`raw-report.json`)
- `generatedAt`, `environment`, `account {id, label, platform}`
- `summary {equity, availableCash, totalInvested, unrealizedPnl, totalFees, positionCount}`
- `exposure[] {symbol, invested, pnl, positions, units, weightPct}`
- `sideDistribution {long, short} {amount, pct, count}`
- `risk {positionsWithoutSL, totalMaxLoss, maxLossPctOfEquity}`
- `topWinners[]`, `topLosers[]` (5 each)
- `positions[]` ReportPosition: `symbolFull, isBuy, amount, units, leverage, openRate, pnl, pnlPct, fees, hasSL, slDistance, maxLoss, openDateTime`
- `pendingOrders[]` raw: `ticket, symbolFull, amount, executionRate, type, sl, tp, magic, comment, timeSetup`
- `history[]` (when included): `positionId, instrumentId, symbolFull, isBuy, leverage, units, initialInvestment, netProfit, openDateTime, closeDateTime, closeReason`

### Bridge-available, NOT persisted (gap to close in Phase 1)
From `AccountInfoResponse`: `login, balance, equity, margin, free_margin, margin_level, currency, server, leverage, trade_allowed, profit, name, company`.
Position fields not surfaced today: `tp`, `time_update`, `swap` (we have `fees` = swap), `magic`, `comment`, `identifier`.

## Phases

### Phase 1 — Backend: persist account info
- Extend `Mt5AccountReport` interface with `accountInfo: { login, balance, equity, margin, freeMargin, marginLevel, currency, server, leverage, tradeAllowed, profit, name?, company? }`.
- Populate it inside `buildMt5AccountReport`.
- Mirror in eToro builder where data is available (currency at minimum).
- Verify by regenerating sample report and inspecting `raw-report.json`.

### Phase 2 — UI shell rewrite (visual hierarchy)
Replace flat list of sections with a compact, scannable layout:
1. **Sticky header strip**: back, title, environment chip, generated time (relative), download JSON button, delete button.
2. **Hero row** (2 columns):
   - **Account card**: label, platform, login, server, currency, leverage, trade-allowed badge.
   - **Balance card**: equity (big), balance, P&L (color), margin level gauge.
3. **KPI strip**: 4 compact stats — Positions, Total Invested, Unrealized P&L, Free Margin (replaces 8-card grid).
4. Risk panel (existing, polished).

### Phase 3 — Charts
Use existing `ChartCardComponent` + chart.js (already a dep).
- **Side distribution doughnut** — long vs short by invested amount, with counts in tooltip.
- **Exposure-by-symbol horizontal bar** — top 10 symbols by invested; show P&L color overlay.
- **(if history present)** P&L distribution histogram of closed-trade `netProfit`.

Layout: 2-column grid on desktop, stack on mobile.

### Phase 4 — Tables polish
- **Open Positions** add columns: TP, Swap, Age (open→now), full open timestamp tooltip. Sort by P&L by default. Sticky header.
- **Pending Orders** add columns: SL, TP, age, comment.
- **History** add columns: Close reason, Duration (close-open if open known else "—"), Close timestamp.
- Add a simple text filter (symbol substring) above each table.
- Show empty-state message instead of hiding the section silently when there is data elsewhere.

### Phase 5 — Actions & polish
- Download `raw-report.json` button (uses already-exposed `r.raw`).
- "Open in JSON viewer" link to manifest path (optional).
- Keyboard shortcut `g l` → back to logs.
- Verify with `tsc --noEmit` and manual reload of sample report.

## Out of scope (not now)
- Live refresh from MT5 from inside the viewer (the report is a snapshot).
- Editable manifest fields beyond name (already supported via `/rename`).
- Multi-report comparison.
