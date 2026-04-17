# Report UI Upgrade — Ideas

## Current State

Report page (`/logs/:platform/:runId/report`) shows 9 sections with aggregated data only.
3 components exist but unused (MAE/MFE, Duration). No per-instrument drill-down.
Monte Carlo, drawdown details, and risk-of-ruin never surface in UI.

---

## Option A: Enhanced Report Page (Tabs)

Add a tab bar at the top of the existing report page:

```
[ Overview ]  [ Instruments ]  [ Risk ]  [ Monte Carlo ]
```

### Tab: Overview (current)
- Existing 9 sections, untouched

### Tab: Instruments
- **Comparison table**: sortable table with all instruments as rows
  - Columns: Symbol | Trades | Win Rate | Net P&L | Profit Factor | Expectancy | Max DD% | Sharpe | Kelly | Risk of Ruin
  - Color-code cells (green/red gradients by value)
- **Heatmap**: instruments × metrics matrix (quick visual scan)
- Click any row → navigate to per-instrument detail (Option C below)

### Tab: Risk
- **Drawdown chart**: per-instrument max drawdown % bars (sorted worst→best)
- **Risk of Ruin**: per-instrument probability display
- **Kelly Fraction**: per-instrument bar chart (optimal vs actual position sizing)
- Wire existing `mae-mfe-chart` and `mae-mfe-scatter` components here

### Tab: Monte Carlo
- **Equity distribution**: histogram of simulated final equities
- **Confidence bands**: P5 / Median / P95 per instrument
- **Prob of ruin**: per-instrument visual (gauge or traffic light)
- **Median max drawdown**: per instrument

---

## Option B: Instrument Detail Page (New Route)

New route: `/logs/:platform/:runId/:symbol/report`

Accessible from:
- Instruments tab (click row)
- Trade Viewer (button)
- Report header (symbol selector dropdown)

### Sections:
1. **Header**: Symbol name, direction bias, trade count, net P&L badge
2. **Stat Cards**: Same 10 cards but with per-instrument values
   - Add: Max DD %, Max DD $, Risk of Ruin, Monte Carlo median equity
3. **Equity Curve**: Only this symbol's trades
4. **P&L per Trade**: Only this symbol
5. **Monte Carlo Panel**:
   - Simulated equity fan chart (P5/P25/median/P75/P95 bands)
   - Final equity histogram
   - Prob of ruin gauge
6. **MAE/MFE Scatter**: How far trades went for/against before close
7. **Trade Duration Distribution**: Bar chart of how long trades last
8. **R-Multiple Distribution**: Histogram
9. **Trade Table**: Filtered to symbol
10. **"Open in Trade Viewer" button** → links to candle chart for this symbol

### Data Source:
- API: new endpoint `GET /api/logs/backtests/{platform}/{runId}/{symbol}/summary`
  - Returns `{symbol}/summary.json` directly (already exists on disk)
- Trades: filter existing `/trades` endpoint by symbol, or new `/{symbol}/trades`

---

## ⭐ Option C: Hybrid (Recommended)

Combine A + B for progressive disclosure:

1. **Report page** gets a chip bar at top with instrument list
2. Clicking "All Instruments" → shows current aggregated view + new Instrument Comparison Table
3. Clicking specific symbol → same page layout but scoped to that symbol
   - URL updates to `/logs/:platform/:runId/report?symbol=BTC`
   - All charts/tables filter to that symbol
   - Monte Carlo + MAE/MFE panels appear (hidden on "All" view since data is per-instrument)

### Why This Wins:
- **No new route** — query param `?symbol=BTC` does all the work
- **Max reuse** — same section components, different data input
- **Progressive disclosure** — "All" = overview, click symbol = deep dive
- **Zero page transitions** — smooth UX, user stays oriented
- **Incremental delivery** — each phase ships independently and adds value

### Layout Sketch (All Instruments):
```
┌─────────────────────────────────────────────────────────┐
│ ← Back   Backtest Report   [Trade Viewer]               │
│ 2026-04-17 | OneDay | 1000 candles | 55 trades           │
├─────────────────────────────────────────────────────────┤
│ [ 🌍 All ]  [ BTC ]  [ GOLD ]  [ GBPUSD ]  [ ... ]    │  ← chip bar
├─────────────────────────────────────────────────────────┤
│                                                         │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │
│  │Trades│ │WinRt │ │ PnL  │ │ PF   │ │Kelly │          │  ← stat cards
│  │  55  │ │14.5% │ │+57.67│ │ 1.17 │ │0.022 │          │
│  └──────┘ └──────┘ └──────┘ └──────┘ └──────┘          │
│                                                         │
│  ┌──────────────────────────────────────────────┐       │
│  │         📈 Equity Curve (all trades)          │       │
│  └──────────────────────────────────────────────┘       │
│                                                         │
│  ┌──────────────────────────────────────────────┐       │
│  │     📊 Instrument Comparison Table            │       │  ← NEW
│  │  Symbol │ Trades │ WR │ PnL │ PF │ DD% │ ... │       │
│  │  BTC    │   5    │20% │+363 │15.5│ 0.9 │     │       │
│  │  GOLD   │   7    │14% │ +13 │ 1.3│ 1.3 │     │       │
│  │  GBPUSD │   8    │ 0% │ -54 │ 0  │16.5 │ 🔴  │       │
│  └──────────────────────────────────────────────┘       │
│                                                         │
│  [P&L per Trade] [Symbol P&L] [Win/Loss] [R-Mult]      │
│  [Gantt Timeline] [MAE/MFE] [Duration] [Trade Table]   │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

### Layout Sketch (BTC Selected):
```
┌─────────────────────────────────────────────────────────┐
│ ← Back   Backtest Report   [Trade Viewer → BTC]        │
│ 2026-04-17 | OneDay | 1000 candles | 5 trades (BTC)     │
├─────────────────────────────────────────────────────────┤
│ [ 🌍 All ]  [•BTC•]  [ GOLD ]  [ GBPUSD ]  [ ... ]    │  ← BTC active
├─────────────────────────────────────────────────────────┤
│                                                         │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │
│  │Trades│ │WinRt │ │ PnL  │ │ PF   │ │Sharpe│          │
│  │   5  │ │ 20%  │ │+363  │ │15.5  │ │0.41  │          │
│  └──────┘ └──────┘ └──────┘ └──────┘ └──────┘          │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                   │
│  │MaxDD%│ │ RoR  │ │Kelly │ │MC Med│                    │  ← extra cards
│  │0.89% │ │ 1.0  │ │0.187 │ │ 988  │                    │
│  └──────┘ └──────┘ └──────┘ └──────┘                   │
│                                                         │
│  ┌──────────────────────────────────────────────┐       │
│  │        📈 Equity Curve (BTC only)             │       │
│  └──────────────────────────────────────────────┘       │
│                                                         │
│  ┌───────────────────┐ ┌────────────────────────┐       │
│  │ 🎲 Monte Carlo    │ │  📉 MAE/MFE Scatter    │       │  ← only when
│  │ P5:  988          │ │  (max adverse/favorable │       │    symbol
│  │ Med: 988          │ │   excursion per trade)  │       │    selected
│  │ P95: 988          │ │                         │       │
│  │ Ruin: 0%          │ │                         │       │
│  └───────────────────┘ └────────────────────────┘       │
│                                                         │
│  [P&L per Trade] [Duration] [R-Mult] [Trade Table]     │
│                                                         │
│         [ 🔍 Open BTC in Trade Viewer ]                 │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

---

## Implementation Phases

### Phase 1 — Quick Wins (wire existing)
- Wire `mae-mfe-chart`, `mae-mfe-scatter`, `duration-chart` in report template
- Add Monte Carlo stat cards (median equity, P5, P95, prob ruin)
- Add max drawdown card
- Backend: new `GET /{runId}/{symbol}/summary` endpoint

### Phase 2 — Instrument Comparison Table
- Fetch all per-instrument summaries (parallel API calls or new bulk endpoint)
- Sortable table: Symbol | Trades | WR | PnL | PF | Expectancy | DD% | Sharpe | Kelly | RoR
- Color-coded cells (green/red gradient)
- Click row → set `?symbol=X`

### Phase 3 — Symbol Selector (Chip Bar)
- Mat-chip-listbox at top: "All" + each symbol
- `?symbol=` query param ↔ signal binding
- All section components receive filtered trades
- Show/hide Monte Carlo + MAE/MFE panels based on scope

### Phase 4 — Per-Symbol Extras
- Monte Carlo panel (confidence bands visualization)
- Risk section (drawdown chart + RoR display)
- "Open in Trade Viewer" button per symbol
