# ArpaBox — Flow Diagrams

Overview of how all the pieces of the system fit together.

---

## 1. Ecosystem Overview

```
┌──────────────────────────────────────────────────────────────────────────┐
│                           YOU (Trader)                                    │
│                                                                          │
│   Eyes on the chart           Review logs              Configure         │
│   (TradingView)               (JSONL / summaries)      (parameters.json) │
└─────┬──────────────────────────────┬──────────────────────────┬──────────┘
      │                              │                          │
      ▼                              │                          ▼
┌─────────────────┐                  │               ┌────────────────────┐
│   TradingView   │                  │               │  config/           │
│                 │                  │               │  ├─ .env           │
│ Indicator 1:   │                  │               │  ├─ parameters.json│
│  Box Engine    │                  │               │  └─ instruments.json│
│  Bubble Engine │                  │               └────────┬───────────┘
│  MA 500        │                  │                        │
│                 │                  │                        │
│ Indicator 2:   │                  │                        ▼
│  Structure Eng │                  │         ┌──────────────────────────┐
│  ZigZag + HH/  │                  │         │    ArpaBox Agent (bot)   │
│  HL/LH/LL      │                  │         │    python -m agent.main  │
│                 │                  │         └──────────┬───────────────┘
│ (Pine Script    │                  │                    │
│  = visual only) │                  │                    ▼
└─────────────────┘                  │         ┌──────────────────────────┐
                                     │         │     eToro Public API     │
  No direct connection ─────────────┘         │  REST + WebSocket        │
  between TradingView and the bot.            │  (demo or real)          │
  They are parallel tools.                    └──────────────────────────┘
```

**Key point:** TradingView and the Bot are **independent**. Both implement the same ArpaBox strategy but do not communicate with each other. TradingView is your visual tool; the bot executes autonomously.

---

## 2. Bot Flow (deterministic mode)

```
python -m agent.main
```

```
                         ┌─────────────┐
                         │    START    │
                         └──────┬──────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │  Load configuration    │
                    │  .env + parameters +   │
                    │  instruments            │
                    └───────────┬───────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │  Resolve instruments   │
                    │  symbol → instrumentId │
                    │  (eToro API)           │
                    └───────────┬───────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │          CYCLE every 5 min         │
              │                                    │
              │    ┌────────────────────────┐      │
              │    │ Safeguards active?     │      │
              │    │ (daily loss >3%)       │──Yes──┼──→ Pause 24h
              │    └──────────┬─────────────┘      │
              │               │ No                 │
              │               ▼                    │
              │    ┌────────────────────────┐      │
              │    │ Active session?        │      │
              │    │ LON 09-10 / NY 15:30-  │──No──┼──→ Wait
              │    │ 16:30                  │      │
              │    └──────────┬─────────────┘      │
              │               │ Yes                │
              │               ▼                    │
              │    ┌────────────────────────┐      │
              │    │  For each instrument:  │      │
              │    │  XAUUSD, BTC, ETH...   │      │
              │    │                        │      │
              │    │  → Fetch 4H + 1H candles│     │
              │    │  → MA500               │      │
              │    │  → Trend (HH/HL/LH/LL)│      │
              │    │  → Box Engine          │      │
              │    │  → Signal A or B?      │      │
              │    │  → Risk sizing (1%)    │      │
              │    │  → Place order         │      │
              │    └────────────────────────┘      │
              │                                    │
              └────────────────────────────────────┘
```

---

## 3. LLM Agent Flow

```
python -m agent.main --agent                # analysis only
python -m agent.main --agent --execute      # analysis + execution
```

```
              ┌────────────────────────────────────┐
              │       SAME CYCLE AS THE BOT        │
              │                                    │
              │  Fetch candles → MA500 → Trend →   │
              │  Box Engine → Signal A/B detected  │
              │                                    │
              │         Signal found?              │
              └──────────────┬─────────────────────┘
                             │ Yes
                             ▼
              ┌────────────────────────────────────┐
              │   Build context for LLM:           │
              │                                    │
              │   {symbol, trend, signal_type,     │
              │    direction, entry, sl, box_top,  │
              │    box_bottom, ma500, capital...}   │
              └──────────────┬─────────────────────┘
                             │
                             ▼
              ┌────────────────────────────────────┐
              │         Local LLM (Ollama)         │
              │                                    │
              │   "You are an expert analyst in    │
              │    the ArpaBox strategy..."         │
              │                                    │
              │   Responds with JSON:              │
              │   {verdict, confidence, reasoning}  │
              └──────────────┬─────────────────────┘
                             │
                 ┌───────────┼───────────┐
                 │           │           │
                 ▼           ▼           ▼
             APPROVE       VETO      ABSTAIN
                 │           │           │
                 │        No trade    conf < 50%?
                 │        (log)       Yes → No trade
                 │                    No ↓
                 ▼                       ▼
          ┌──────────────┐        ┌──────────────┐
          │ --execute ?  │        │ --execute ?  │
          └──────┬───────┘        └──────┬───────┘
            Yes  │   No            Yes  │   No
             │   │    │             │   │    │
             ▼   │    ▼             ▼   │    ▼
          TRADE  │  Log only     TRADE  │  Log only
                 │                      │
                 └──────────────────────┘
```

---

## 4. Backtest Flow

```
python -m agent.main --backtest
```

```
┌─────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ eToro API   │────▶│ Download candles  │────▶│ Simulate bar-by- │
│ (historical)│     │ 1H × 1000 bars   │     │ bar same strategy│
└─────────────┘     └──────────────────┘     └────────┬─────────┘
                                                      │
                    ┌─────────────────────────────────┘
                    │
                    ▼
     ┌──────────────────────────────────────────┐
     │           Generate report                 │
     │                                           │
     │  ├─ trades.jsonl     (each trade)        │
     │  ├─ summary.json     (global metrics)    │
     │  │   Win rate, Sharpe, Kelly, drawdown,  │
     │  │   risk of ruin, profit factor          │
     │  ├─ report.md        (readable summary)  │
     │  └─ Monte Carlo      (10K simulations)   │
     │                                           │
     │  Output: logs/backtest/{SYMBOL}/          │
     └──────────────────────────────────────────┘
```

---

## 5. Complete System Data Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                         │
│  eToro Public API                                                       │
│  ════════════════                                                       │
│                                                                         │
│  REST: https://public-api.etoro.com/api/v1                              │
│  ├── GET /instruments          (instrument list)                        │
│  ├── GET /candles/{id}         (historical candles)                     │
│  ├── POST /orders              (place order)                            │
│  ├── DELETE /orders/{id}       (cancel order)                           │
│  └── GET /portfolio            (open positions)                         │
│                                                                         │
│  WebSocket: wss://ws.etoro.com/ws                                       │
│  └── real-time candle stream                                            │
│                                                                         │
└────────────────┬───────────────────────────────────┬────────────────────┘
                 │                                   │
        ┌────────┘                                   └────────┐
        │ rate-limited                                        │
        │ 60 GET/min                                          │
        │ 20 POST/min                                         │
        ▼                                                     ▼
┌───────────────────┐                             ┌───────────────────────┐
│  lib/              │                             │  lib/                 │
│  etoro_client.py   │  REST async (httpx)         │  etoro_ws.py          │
│  rate_limiter.py   │                             │  auto-reconnect       │
│  instrument_cache  │                             │  (websockets)         │
└────────┬──────────┘                             └───────────────────────┘
         │
         │  Candles, portfolio, orders
         ▼
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  strategy/   ← PURE LOGIC (no I/O, no API)                  │
│  ══════════                                                  │
│                                                              │
│  ma500.py ──────▶ trend.py ──────▶ box_engine.py             │
│  (MA 500)        (HH/HL/LH/LL)    (BUILDING→CONFIRMED→      │
│                                     BROKEN)                  │
│                                       │                      │
│                        ┌──────────────┤                      │
│                        ▼              ▼                      │
│                   signals.py    bubble_engine.py              │
│                   (Signal A/B)  structure_engine.py           │
│                        │        rejection.py                 │
│                        ▼        session_filter.py            │
│                   risk.py       invalidation.py              │
│                   (1% + frag)                                │
│                                                              │
└──────────────┬───────────────────────────────────────────────┘
               │
               │  Signal {entry, sl, direction, lot}
               ▼
┌──────────────────────────────────────────────────────────────┐
│  (if --agent)                                                │
│                                                              │
│  agent/llm_bridge.py ──────────▶ Ollama (localhost:11434)    │
│                                   or OpenAI-compatible       │
│                                                              │
│  Input:  signal context                                      │
│  Output: {verdict: APPROVE|VETO|ABSTAIN, confidence, why}    │
│                                                              │
└──────────────┬───────────────────────────────────────────────┘
               │
               │  If approved (or bot mode without LLM)
               ▼
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  execution/                                                  │
│  ══════════                                                  │
│                                                              │
│  order_manager.py ────▶ eToro API (POST /orders)             │
│  position_manager.py ──▶ Trailing SL, breakeven, close      │
│  portfolio_tracker.py ─▶ Capital, P&L, daily limits          │
│                                                              │
└──────────────────────────────────────────────────────────────┘
               │
               │  Everything is logged
               ▼
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  logging_arpa/                                               │
│  ═════════════                                               │
│                                                              │
│  logs/{env}/                                                 │
│  ├── analysis/   ← trend, MA500, box per cycle               │
│  ├── signals/    ← detected A/B signals                      │
│  ├── orders/     ← placed/cancelled orders                   │
│  ├── positions/  ← SL moves, closes                          │
│  ├── state/      ← agent state per cycle                     │
│  ├── info/       ← LLM verdicts                              │
│  ├── errors/     ← exceptions                                │
│  └── summary/    ← daily summary                             │
│                                                              │
│  Format: JSONL (one JSON line per event)                     │
│  Rotation: one file per day (YYYY-MM-DD.jsonl)               │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## 6. TradingView vs Bot — What Each One Does

```
┌──────────────────────────┐          ┌──────────────────────────┐
│      TradingView         │          │      Bot / Agent         │
│      (visual)            │          │      (automatic)         │
├──────────────────────────┤          ├──────────────────────────┤
│                          │          │                          │
│  ArpaBox_Indicator       │          │  strategy/               │
│  ├─ Box Engine (macro)   │ ◀═══════╪═▶ box_engine.py          │
│  ├─ Bubble Engine (micro)│ ◀═══════╪═▶ bubble_engine.py       │
│  └─ MA 500               │ ◀═══════╪═▶ ma500.py               │
│                          │          │                          │
│  ArpaBox_StructBoxes     │          │  strategy/               │
│  ├─ Structure Engine     │ ◀═══════╪═▶ structure_engine.py    │
│  ├─ ZigZag HH/HL/LH/LL  │ ◀═══════╪═▶ trend.py               │
│  ├─ AB Levels (debug)    │          │                          │
│  ├─ Pivot Boxes (debug)  │          │  (debug tools are only   │
│  └─ Raw Pivots (debug)   │          │   visual, not in the bot)│
│                          │          │                          │
├──────────────────────────┤          ├──────────────────────────┤
│  Language: Pine Script   │          │  Language: Python        │
│  Execution: on TV cloud  │          │  Execution: your PC/VPS  │
│  Output: charts          │          │  Output: orders + logs   │
│  Trading: manual (you)   │          │  Trading: automatic      │
└──────────────────────────┘          └──────────────────────────┘
         ◀═══════╪═▶  = same logic, different implementation
```

---

## 7. Traded Instruments

| Symbol | Type | Notes |
|---------|------|-------|
| XAUUSD | Commodity | Gold — the main one |
| BTCUSD | Crypto | Bitcoin |
| ETHUSD | Crypto | Ethereum |
| EURUSD | Forex | Euro/Dollar |
| GBPUSD | Forex | Pound/Dollar |
| US500 | Index | S&P 500 |
| NAS100 | Index | Nasdaq 100 |

All are configured in `config/instruments.json`. The `instrument_id` is resolved automatically against the eToro API at startup.
