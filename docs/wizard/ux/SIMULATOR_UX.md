# Simulator — UX Design Document

## Overview

The **Simulator** page is a real-time strategy testing playground. The user picks an instrument, downloads candle data, selects a Pine strategy, tweaks its inputs, and watches the strategy execute bar-by-bar on a chart — seeing entries, exits, indicators, and P/L as they happen.

**Nav position:** Between **Operate** and **Backtest**.

---

## Core Difference vs Backtest

| Aspect         | Backtest                          | Simulator                              |
|----------------|-----------------------------------|----------------------------------------|
| Execution      | Full run → see results at end     | Bar-by-bar replay with visual feedback |
| Strategy       | Python `.py` scripts              | Same `.py` scripts, reuses backtest engine |
| Settings       | Fixed before run                  | Adjustable → re-runs backend, replays  |
| Chart          | Post-hoc (TradeViewer)            | Live-updating during replay            |
| Output         | Summary stats + trade list        | Pre-computed per-bar state replayed visually |
| Goal           | Statistical validation            | Visual intuition & strategy tuning     |

---

## Page Layout

```
┌─────────────────────────────────────────────────────────────────────┐
│  SIMULATOR                                                          │
├──────────────┬──────────────────────────────────────────────────────┤
│              │                                                      │
│  LEFT PANEL  │                  CHART AREA                          │
│  (config)    │          (Lightweight Charts)                        │
│              │                                                      │
│  ┌────────┐  │  ┌──────────────────────────────────────────────┐    │
│  │ Symbol │  │  │                                              │    │
│  ├────────┤  │  │   Candlestick chart + overlays               │    │
│  │ Source │  │  │   - Price action                              │    │
│  ├────────┤  │  │   - Strategy indicators (MA, RSI, etc.)      │    │
│  │Strategy│  │  │   - Entry/exit markers (▲ ▼)                  │    │
│  ├────────┤  │  │   - Box overlays (if ArpaBox strategy)        │    │
│  │Settings│  │  │   - SL/TP lines                               │    │
│  ├────────┤  │  │                                              │    │
│  │ Data   │  │  └──────────────────────────────────────────────┘    │
│  ├────────┤  │                                                      │
│  │Controls│  │  ┌──────────────────────────────────────────────┐    │
│  └────────┘  │  │  RESULTS BAR                                 │    │
│              │  │  Trades: 12 | Win%: 58% | P/L: +$340 | PF: 1.8│   │
│              │  └──────────────────────────────────────────────┘    │
├──────────────┴──────────────────────────────────────────────────────┤
│  TRADE LOG (collapsible)                                            │
│  #1  BUY GBPUSD @ 1.2650  → TP @ 1.2700  +50 pips  ✓             │
│  #2  SELL GBPUSD @ 1.2710 → SL @ 1.2740  -30 pips  ✗             │
│  ...                                                                │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Left Panel Sections

### 1. Symbol Selection

Single instrument selector (not multi-select like Backtest).

```
┌─ Symbol ──────────────────┐
│  Search: [GBPU...]        │
│                            │
│  ★ Recent                  │
│    GBPUSD · GOLD · BTCUSD │
│                            │
│  Forex                     │
│    EURUSD  GBPUSD  USDJPY │
│  Commodities               │
│    GOLD  SILVER  OIL       │
│  Crypto                    │
│    BTCUSD  ETHUSD          │
│  Indices                   │
│    SPX500  NAS100          │
└────────────────────────────┘
```

- Searchable dropdown with grouped categories
- Recent symbols shown first (persisted in localStorage)
- One symbol at a time

### 2. Data Source

```
┌─ Source ───────────────────┐
│  ○ eToro     ○ Yahoo       │
│  ○ MT5                     │
│                            │
│  Timeframe:  [  1H  ▾ ]   │
│  Candles:    [ 1000    ]   │
│                            │
│  [  Download Data  ]       │
│                            │
│  ✓ 1000 candles loaded     │
│    2024-01-15 → 2025-03-20 │
└────────────────────────────┘
```

- Source radio (same as Backtest)
- Timeframe dropdown (1m, 5m, 15m, 30m, 1H, 4H, 1D, 1W)
- Candle count input (default: 1000)
- Explicit **Download Data** button — data loads into memory, chart renders immediately
- Status line shows loaded range

### 3. Strategy Selection

```
┌─ Strategy ─────────────────┐
│                             │
│  [  ArpaBox_Strategy  ▾ ]  │
│                             │
│  Available:                 │
│   • ArpaBox_Strategy.pine   │
│   • ArpaBox_Indicator.pine  │
│   • substrategies/...       │
│                             │
│  PY variant: ✓ available    │
│  ⚠ No PY variant → need    │
│    transpilation first      │
└─────────────────────────────┘
```

- Dropdown listing Pine files from `/pines` endpoint
- Only strategies with `.py` variant are runnable (show warning if missing)
- Shows kind badge: `strategy` vs `indicator`
- Reuses same Python scripts as Backtest — no separate engine

### 4. Strategy Settings

Dynamic form generated from Pine `input()` declarations (already parsed by backend `GET /pines/{path}`).

```
┌─ Settings ─────────────────┐
│                             │
│  Box Length        [ 20  ]  │
│  Fib Level 1      [0.500]  │
│  Fib Level 2      [0.618]  │
│  Fib Level 3      [0.764]  │
│  MA Period         [ 500 ]  │
│  Show Bubbles      [✓]     │
│  Risk %            [ 1.0 ]  │
│  Session Filter    [strict▾]│
│                             │
│  [ Reset Defaults ]         │
└─────────────────────────────┘
```

- Each Pine `input()` → appropriate form control:
  - `input.int` → number input
  - `input.float` → number input (step=0.001)
  - `input.bool` → toggle/checkbox
  - `input.string` with options → dropdown
  - `input.color` → color picker
  - `input.source` → dropdown (close/open/high/low/hl2/hlc3)
- Values default to Pine defaults
- **Reset Defaults** button restores original values
- Changing any setting → auto-reruns backend simulation (debounced 800ms), then replays result

### 5. Simulation Controls

```
┌─ Controls ─────────────────┐
│                             │
│  Capital:     [ 10,000  ]  │
│  Max Trades:  [    3    ]  │
│                             │
│  Speed: ▸──────────●── ▸▸  │
│         slow            fast│
│                             │
│  [ ▶ Play ] [ ⏸ ] [ ⏹ ]  │
│  [ ⏮ ] [ ◀ Step ] [ ▶ Step│]
│  [ ⏭ Run All ]             │
│                             │
│  Bar: 456 / 1000           │
│  ████████████░░░░░  45%    │
└─────────────────────────────┘
```

- **Capital** and **Max Trades** — same as Backtest
- **Speed slider** — controls bar-by-bar replay speed (50ms → 500ms per bar)
- **Transport controls:**
  - **Play** — auto-advance bars at set speed
  - **Pause** — freeze at current bar
  - **Stop** — reset to bar 0
  - **Step Back / Step Forward** — move ±1 bar
  - **Run All** — instant full execution (skip animation)
- Progress bar showing current position

---

## Execution Model

**Backend-driven, frontend-replayed.**

```
  Frontend                          Backend
  ────────                          ───────
  1. User configures sim
  2. Click Play / Run All
     ──── POST /api/simulator/run ────►
                                    3. Download candles (or use cache)
                                    4. Run .py strategy bar-by-bar
                                    5. Collect per-bar state:
                                       - indicator values
                                       - signals fired
                                       - trades opened/closed
                                       - running P/L
     ◄─── SimulationResult ──────────
  6. Frontend receives full result
  7. Replay bar-by-bar on chart
     (Play/Pause/Step = indexing
      into pre-computed array)
```

### Backend Response Shape

```json
{
  "candles": [...],
  "bars": [
    {
      "index": 0,
      "indicators": { "ma500": 1.2650, "rsi": 45.2 },
      "signals": [],
      "trades": [],
      "equity": 10000
    },
    {
      "index": 234,
      "indicators": { "ma500": 1.2680, "rsi": 32.1 },
      "signals": [{ "type": "buy", "price": 1.2650 }],
      "trades": [{ "id": 1, "dir": "BUY", "entry": 1.2650, "sl": 1.2600, "tp": 1.2750 }],
      "equity": 10000
    }
  ],
  "summary": { "trades": 12, "winRate": 0.58, "pnl": 340.50, "pf": 1.82, "maxDD": -180, "sharpe": 1.4 }
}
```

Why Python backend, not JS in browser:
- **Reuse** — same `.py` strategies + execution engine as Backtest
- **No second engine** — zero duplication, one source of truth
- **All strategies work** — no JS variant dependency
- **Tradeoff** — ~1-2s wait on settings change for backend recompute (acceptable)

---

## Chart Area

Uses **TradingView Lightweight Charts** (already in project for TradeViewer).

### Layers

| Layer             | Description                                    |
|-------------------|------------------------------------------------|
| Candlesticks      | OHLCV price data                               |
| Volume            | Volume histogram at bottom                     |
| Indicator lines   | MA, EMA, etc. from strategy outputs            |
| Box overlays      | Consolidation boxes (BUILDING/CONFIRMED/BROKEN)|
| Fibonacci levels  | Horizontal lines at 0.5, 0.618, 0.764          |
| Signal markers    | ▲ buy / ▼ sell at entry points                 |
| SL/TP lines       | Dashed lines showing stop-loss and take-profit |
| Trade zones       | Shaded regions for active positions             |

### Behavior

- Chart renders all loaded candles immediately (greyed out / low opacity)
- As simulation plays, bars "activate" left-to-right (full opacity) — frontend indexes into `bars[]` array
- Indicators draw progressively from pre-computed `bars[i].indicators`
- Entry/exit markers appear at trigger bars from `bars[i].signals`
- Active position shows floating P/L from `bars[i].equity`
- **No execution logic in frontend** — purely a replay/visualization layer

---

## Results Bar

Sticky bar below chart, always visible during simulation.

```
Trades: 12  |  Won: 7 (58%)  |  Lost: 5 (42%)  |  P/L: +$340.50  |  PF: 1.82  |  Max DD: -$180  |  Sharpe: 1.4
```

- Updates live as simulation progresses
- Metrics: trade count, win rate, net P/L, profit factor, max drawdown, Sharpe ratio

---

## Trade Log

Collapsible panel at bottom.

```
┌─ Trade Log ──────────────────────────────────────────────────────────┐
│ #  │ Dir  │ Entry Price │ Exit Price │ Pips  │ P/L     │ Bar  │ Dur │
│ 1  │ BUY  │ 1.26500     │ 1.27000   │ +50.0 │ +$125   │ 234  │ 12  │
│ 2  │ SELL │ 1.27100     │ 1.27400   │ -30.0 │ -$75    │ 301  │ 8   │
│ 3  │ BUY  │ 1.26800     │ —         │ +20.0 │ +$50 ⟳  │ 456  │ —   │
└──────────────────────────────────────────────────────────────────────┘
```

- Click row → chart scrolls to that trade's entry bar
- Open trades show running P/L with ⟳ icon
- Color-coded: green for profit, red for loss

---

## User Flow

```
1. Open Simulator page
2. Select symbol (e.g., GBPUSD)
3. Pick source + timeframe + count
4. Click "Download Data" → chart populates with candles
5. Select strategy (e.g., ArpaBox_Strategy.pine)
   → Settings panel populates with strategy inputs
6. Adjust settings if desired
7. Click Play (or Run All for instant results)
   → Backend runs .py strategy, returns per-bar state
8. Frontend replays bar-by-bar on chart
   → Indicators draw, signals fire, trades open/close
9. Review Results Bar + Trade Log
10. Tweak settings → backend re-runs → new replay
11. Try different symbol or strategy → repeat
```

---

## States

| State         | Left Panel            | Chart                  | Results       |
|---------------|-----------------------|------------------------|---------------|
| **Empty**     | All sections visible  | Empty placeholder      | Hidden        |
| **Data loaded** | Symbol + source done | Candles visible (grey) | Hidden        |
| **Ready**     | Strategy selected     | Candles visible        | Hidden        |
| **Playing**   | Controls active       | Progressive rendering  | Live updating |
| **Paused**    | Step buttons active   | Frozen at current bar  | Current stats |
| **Done**      | All enabled           | Full chart + overlays  | Final stats   |

---

## Responsive Considerations

- **Desktop (>1200px):** Side-by-side layout as shown above
- **Tablet (768-1200px):** Left panel collapses to top accordion, chart below
- **Mobile (<768px):** Not targeted (chart interaction requires desktop)

---

## Future Enhancements (out of scope for v1)

- Compare multiple strategies on same data
- Save/load simulation presets
- Export simulation results to Backtest format
- Candle-by-candle manual trading mode (no strategy, user clicks buy/sell)
- Multi-timeframe view (e.g., 1H chart + 4H context)
- Shareable simulation links
