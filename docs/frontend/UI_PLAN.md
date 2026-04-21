# UI/UX Plan — ArpaBox Cockpit (v1)

> **Scope**: First version. Visual upgrade of the CLI wizard, not a full trading desk.
> The "Operate" feature is out of scope for v1 — marked as "Coming Soon".

## Design Philosophy

- **Wizard-powered**: Same flows as the CLI wizard but with a proper GUI
- **Dark theme**: Trading-oriented, high-contrast data, GitHub Dark base
- **Status colors**: Green = profit/ok, Red = loss/error, Orange = warning, Blue = info, Gray = inactive
- **Simple navigation**: Sidebar with 7 sections, no nested menus

---

## Global Layout

```
┌─────────────────────────────────────────────────────────────────┐
│ TOPBAR                                                          │
│ [☰]  ArpaBox Cockpit                            [Theme] [⚙]   │
├──────────┬──────────────────────────────────────────────────────┤
│ SIDEBAR  │                                                      │
│          │  MAIN CONTENT AREA                                   │
│ 📊 Dash  │                                                      │
│ 🎯 Trade │  (varies by selected page)                           │
│ 🧪 Back  │                                                      │
│ 📄 Logs  │                                                      │
│ 🔧 Tools │                                                      │
│ ⚙ Config │                                                      │
│ 👥 Accts │                                                      │
│          │                                                      │
│          │                                                      │
│          │                                                      │
├──────────┴──────────────────────────────────────────────────────┤
│ STATUSBAR                                                       │
│ ArpaBox v0.1.0  │  Backend: ● Connected  │  14 Apr 2026 09:42  │
└─────────────────────────────────────────────────────────────────┘
```

### Topbar
- **Hamburger**: Toggle sidebar collapse (icon-only mode)
- **Title**: "ArpaBox Cockpit" — click → Dashboard
- **Theme toggle**: Dark/light (dark default)
- **Settings gear**: General preferences (refresh interval, date format)

### Sidebar (7 items)
| Icon | Label | Route | Notes |
|------|-------|-------|-------|
| 📊 | Dashboard | `/` | Home, overview of recent activity |
| 🎯 | Operate | `/operate` | Grayed out — "Coming Soon" badge |
| 🧪 | Backtest | `/backtest` | Form → run → results/report |
| 📄 | Logs | `/logs` | Browse all log directories |
| 🔧 | Tools | `/tools` | Pine tools, deploy, clean |
| ⚙ | Config | `/config` | Edit workspace config overlays + platform configs |
| 👥 | Accounts | `/accounts` | Trading account connections |

- Collapsible to icon-only
- Active page = accent bar on left edge
- "Operate" disabled with lock icon + tooltip "Coming soon — v2"

### Status Bar
- App version
- Backend connection status (green dot / red dot)
- Current date/time

---

## Pages

### 1. Dashboard

The dashboard is the landing page. Shows a high-level overview of recent activity across the system. No live trading data in v1 — focuses on **backtest history**, **system health**, and **quick actions**.

#### Dashboard Ideas — What Matters in v1

Since v1 has no live trading, the dashboard serves as a **command center for backtesting and system status**. Three layout options considered:

**Option A — Activity Feed (recommended for v1)**
Focus on "what happened recently" + quick actions. Simple, useful from day one.

```
┌─────────────────────────────────────────────────────────────────┐
│  QUICK ACTIONS                                                   │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐            │
│  │ 🧪 New       │ │ 🔧 Pine      │ │ ⚙ Edit       │            │
│  │ Backtest     │ │ Tools        │ │ Config       │            │
│  └──────────────┘ └──────────────┘ └──────────────┘            │
│                                                                  │
│  SYSTEM STATUS                                                   │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ Backend   ● Connected    │ Accounts  2 configured          │  │
│  │ Log files 156 entries    │ Cache     245 MB (candles)      │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  RECENT BACKTESTS                                                │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ Date         │ Symbol │ Trades │ Win Rate │ Net P/L │ →    │  │
│  │ 13 Apr 14:42 │ GOLD   │ 34     │ 32%      │ -$1,402 │ [📄]│  │
│  │ 13 Apr 14:25 │ GOLD   │ 6      │ 0%       │ -$1,028 │ [📄]│  │
│  │ 13 Apr 12:13 │ GOLD   │ 28     │ 39%      │ +$820   │ [📄]│  │
│  │ 12 Apr 20:17 │ BTC    │ 12     │ 58%      │ +$2,340 │ [📄]│  │
│  │ 12 Apr 20:14 │ EURUSD │ 45     │ 44%      │ -$156   │ [📄]│  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  CONFIGURED ACCOUNTS                                             │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ eToro Demo      │ ● Connected  │ Capital: $10,000          │  │
│  │ MT5 Practice    │ ○ Not config │ —                          │  │
│  └────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

**Option B — Metrics-Heavy**
Better when backtests accumulate. Shows aggregate stats across all runs.

```
┌─────────────────────────────────────────────────────────────────┐
│  SUMMARY CARDS                                                   │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌──────────────┐ │
│  │ Total Runs │ │ Best WR    │ │ Best Sharpe│ │ Avg Net P/L  │ │
│  │    24      │ │   64%      │ │   1.82     │ │   +$340      │ │
│  └────────────┘ └────────────┘ └────────────┘ └──────────────┘ │
│                                                                  │
│  P/L DISTRIBUTION (histogram of all backtest results)            │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │     ▐█                                                     │  │
│  │   ▐███                                                     │  │
│  │  ▐█████▐█                                                  │  │
│  │ ▐███████████▐█   ▐█▐█                                     │  │
│  │ ──────────────────────────                                 │  │
│  │ -$2k  -$1k   $0   +$1k  +$2k                              │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  RECENT BACKTESTS (same table as Option A)                       │
└─────────────────────────────────────────────────────────────────┘
```

**Option C — Minimal**
Just quick actions and recent runs. Cleanest, least visual noise.

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                  │
│               Welcome to ArpaBox Cockpit                         │
│                                                                  │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐            │
│  │ 🧪 Backtest  │ │ 📄 Logs      │ │ 🔧 Tools     │            │
│  │ Run new      │ │ Browse       │ │ Pine scripts │            │
│  └──────────────┘ └──────────────┘ └──────────────┘            │
│                                                                  │
│  Last 5 backtests:                                               │
│  • GOLD — 13 Apr 14:42 — 34 trades, -$1,402 (32% WR)          │
│  • GOLD — 13 Apr 14:25 — 6 trades, -$1,028 (0% WR)            │
│  • GOLD — 13 Apr 12:13 — 28 trades, +$820 (39% WR)            │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Decision**: **Option A** for v1. Covers quick navigation, system health, recent results at a glance. Can evolve into Option B as data accumulates.

---

### 2. Operate (Coming Soon)

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                  │
│  🎯 Operate                                                      │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │                                                            │  │
│  │     🔒 Coming Soon                                         │  │
│  │                                                            │  │
│  │     Live/demo trading will be available in v2.             │  │
│  │     This includes:                                         │  │
│  │     • Bot demo (paper trading)                             │  │
│  │     • Bot real (live execution)                            │  │
│  │     • Agent analyze (market scanning)                      │  │
│  │     • Agent operate (full autonomous trading)              │  │
│  │                                                            │  │
│  │     For now, use the CLI wizard:                           │  │
│  │     arpabox → Operate                                      │  │
│  │                                                            │  │
│  └────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

### 3. Backtest

Two-phase page: **configuration form** → **results view** (same as wizard flow but visual).

#### Phase 1 — Configuration Form

Mirrors the wizard's 8-step questionnaire but as a single form. Fields pre-filled from the merged workspace defaults (`arpabox.toml` + `arpabox.local.toml`).

```
┌─────────────────────────────────────────────────────────────────┐
│  🧪 Backtest                                                     │
│                                                                  │
│  ┌─ Data Source ───────────────────────────────────────────────┐ │
│  │ Source:    (●) eToro    ( ) Yahoo    ( ) MT5                │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Symbols ──────────────────────────────────────────────────┐  │
│  │                                                             │  │
│  │  Commodities:  [☑ GOLD.24-7] [☐ OIL] [☐ SILVER]           │  │
│  │  Crypto:       [☐ BTC] [☐ ETH] [☐ SOL]                    │  │
│  │  Forex:        [☐ EURUSD] [☐ GBPUSD] [☐ USDJPY]          │  │
│  │                                                             │  │
│  │  Custom: [________________________] (comma-separated)       │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Scripts ──────────────────────────────────────────────────┐  │
│  │ Indicator (.py):  [ArpaBox_Indicator.py     ▼]              │  │
│  │ Strategy (.py):   [ArpaBox_Strategy.py      ▼]              │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Data Range ───────────────────────────────────────────────┐  │
│  │ Timeframe:     [1m ▼]                                       │  │
│  │ Range mode:    (●) By count  ( ) By period  ( ) By dates   │  │
│  │ Count:         [1000        ]                               │  │
│  │ — or —                                                      │  │
│  │ Period:        [1mo ▼]                                      │  │
│  │ — or —                                                      │  │
│  │ From:          [2026-01-01]  To: [2026-04-14]               │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Trading Parameters ───────────────────────────────────────┐  │
│  │ Session:       [strict ▼] (London 09-10 + NY 15:30-16:30)  │  │
│  │ Capital:       [$10,000   ]                                 │  │
│  │ Risk/trade:    [1      ] %                                  │  │
│  │ Max trades:    [3      ]                                    │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Summary ──────────────────────────────────────────────────┐  │
│  │ Source: eToro │ GOLD.24-7 │ 1m │ 1000 candles │ strict     │  │
│  │ Capital: $10,000 │ Risk: 1% │ Indicator: ArpaBox_Indicator │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│                                      [▶ Run Backtest]           │
└─────────────────────────────────────────────────────────────────┘
```

#### Phase 2 — Running + Results

After clicking "Run Backtest", shows a live terminal output (scrollable log), then switches to results when done.

```
┌─────────────────────────────────────────────────────────────────┐
│  🧪 Backtest — Running...                                        │
│                                                                  │
│  ┌─ Console Output ───────────────────────────────────────────┐  │
│  │ ▶ Starting backtest: GOLD.24-7 (eToro, 1m, 1000 candles)  │  │
│  │ ▶ Fetching candle data...                                  │  │
│  │ ▶ Running ArpaBox_Indicator.py...                          │  │
│  │ ▶ Running ArpaBox_Strategy.py...                           │  │
│  │ ▶ Processing trades... 34 trades found                     │  │
│  │ ▶ Generating report...                                     │  │
│  │ ▶ Done! Results saved to logs/etoro/backtest/2026-04-14... │  │
│  │ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ progress bar        │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  [⬅ Back to Form]  [📄 Open Report]  [📊 Open TradeViewer]     │
└─────────────────────────────────────────────────────────────────┘
```

**After completion**, shows the same actions as the wizard's Reports menu:
- **Open TradeViewer** — opens `charts.html` in new tab/window
- **Open Report** — renders `REPORT.md` inline or opens in new tab
- **View Quick Summary** — inline summary cards (same as wizard's Rich table)
- **Open Folder** — link to open the log directory
- **Back to Form** — return to configuration (pre-filled with last values)

Quick summary cards (inline after backtest completes):

```
│  RESULTS                                                         │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐          │
│  │ Trades   │ │ Win Rate │ │ Net P/L  │ │ Sharpe   │          │
│  │    34    │ │   32%    │ │ -$1,402  │ │  -2.15   │          │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘          │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐          │
│  │ Max DD   │ │ Profit F │ │ Avg Win  │ │ Avg Loss │          │
│  │ -10.3%   │ │  0.45    │ │ +$120    │ │ -$171    │          │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘          │
```

---

### 4. Logs

Mirrors the wizard's Reports menu. Two-level navigation: **log list** → **log detail**.

#### Log List

```
┌─────────────────────────────────────────────────────────────────┐
│  📄 Logs                                                         │
│                                                                  │
│  Filters:                                                        │
│  Platform: [All ▼]    Environment: [backtest ▼]                 │
│  Search: [____________________________]                          │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │                                                            │  │
│  │  📁 2026-04-13 14:42 — OneMinute                           │  │
│  │     GOLD.24-7 │ 34 trades │ WR 32% │ -$1,402 │ ⚠ WARN    │  │
│  │     [TradeViewer] [Report] [Summary] [Open Folder] [🗑]   │  │
│  │                                                            │  │
│  │  📁 2026-04-13 14:25 — OneMinute                           │  │
│  │     GOLD.24-7 │ 6 trades │ WR 0% │ -$1,028 │ ⚠ WARN      │  │
│  │     [TradeViewer] [Report] [Summary] [Open Folder] [🗑]   │  │
│  │                                                            │  │
│  │  📁 2026-04-13 12:13 — OneMinute                           │  │
│  │     GOLD.24-7 │ 28 trades │ WR 39% │ +$820 │ ✓ OK         │  │
│  │     [TradeViewer] [Report] [Summary] [Open Folder] [🗑]   │  │
│  │                                                            │  │
│  │  📁 2026-04-12 20:17 — OneMinute                           │  │
│  │     GOLD.24-7 │ 12 trades │ WR 58% │ +$2,340 │ ✓ OK       │  │
│  │     [TradeViewer] [Report] [Summary] [Open Folder] [🗑]   │  │
│  │                                                            │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  Showing 12 log folders │ [Clean All Logs]                       │
└─────────────────────────────────────────────────────────────────┘
```

#### Log Detail — Quick Summary (inline expand or separate view)

```
│  ┌─ Quick Summary ─────────────────────────────────────────────┐ │
│  │ Symbol:    GOLD.24-7     │ Source:    eToro                 │ │
│  │ Timeframe: 1m            │ Candles:   1000                  │ │
│  │ Trades:    34            │ Winners:   11                    │ │
│  │ Losers:    23            │ Win Rate:  32%                   │ │
│  │ Net P/L:   -$1,402       │ Max DD:    -10.3%                │ │
│  │ Sharpe:    -2.15         │ Profit F:  0.45                  │ │
│  │                                                             │ │
│  │ Monte Carlo (10k iterations):                               │ │
│  │ Median Equity: $8,598 │ P5: $7,200 │ P95: $9,800           │ │
│  │ Prob Ruin: 0%          │ Median Max DD: 14.0%               │ │
│  └─────────────────────────────────────────────────────────────┘ │
```

---

### 5. Tools

Mirrors the wizard's Tools menu. Grid of tool cards, each opens a sub-view.

```
┌─────────────────────────────────────────────────────────────────┐
│  🔧 Tools                                                        │
│                                                                  │
│  ┌─ Pine Script Tools ────────────────────────────────────────┐  │
│  │                                                             │  │
│  │  ┌────────────────┐  ┌────────────────┐  ┌──────────────┐  │  │
│  │  │ 🌲 Merge Pine  │  │ � Pine → JS   │  │ 📐 Pine → MQ5│  │  │
│  │  │ pines2pine     │  │ pine2js        │  │ pine2mq5     │  │  │
│  │  │                │  │                │  │              │  │  │
│  │  │ Merge sub-     │  │ Convert .pine  │  │ Convert .pine│  │  │
│  │  │ indicators     │  │ to JavaScript  │  │ to MQL5      │  │  │
│  │  │ into one .pine │  │                │  │              │  │  │
│  │  └────────────────┘  └────────────────┘  └──────────────┘  │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌─ Deploy & Maintenance ─────────────────────────────────────┐  │
│  │                                                             │  │
│  │  ┌────────────────┐  ┌────────────────┐  ┌──────────────┐  │  │
│  │  │ 📦 Deploy MT5  │  │ 🧹 Clean Logs  │  │ 🧹 Clean     │  │  │
│  │  │                │  │                │  │ Caches       │  │  │
│  │  │ Copy .mq5 to  │  │ Delete old     │  │ Clear candle │  │  │
│  │  │ MT5 terminal   │  │ backtest logs  │  │ data cache   │  │  │
│  │  └────────────────┘  └────────────────┘  └──────────────┘  │  │
│  └─────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

#### Tool Sub-views

Each tool opens a panel/dialog with its specific form. Example for **pine2js**:

```
│  📜 Pine → JavaScript                                            │
│                                                                  │
│  Select .pine file:                                              │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ ( ) ArpaBox_Indicator.pine                                 │  │
│  │ (●) ArpaBox_Strategy.pine                                  │  │
│  │ ( ) BoxEngine.pine                                         │  │
│  │ ( ) BubbleEngine.pine                                      │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  Output: scripts/pines/js/ArpaBox_Strategy.js                    │
│                                                                  │
│  [Cancel]                              [▶ Convert]              │
│                                                                  │
│  ┌─ Console Output ───────────────────────────────────────────┐  │
│  │ ▶ Parsing ArpaBox_Strategy.pine...                         │  │
│  │ ▶ Transpiling 342 lines...                                 │  │
│  │ ▶ Output: scripts/pines/js/ArpaBox_Strategy.js             │  │
│  │ ✓ Done!                                                    │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  Also convert to MQL5? [Yes] [No]                                │
```

Example for **pines2pine** (merge):

```
│  🌲 Merge SubIndicators                                          │
│                                                                  │
│  Select .pine files to merge (min 2):                            │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ [☑] sub/BoxEngine.pine                                     │  │
│  │ [☑] sub/BubbleEngine.pine                                  │  │
│  │ [☐] sub/StructureEngine.pine                               │  │
│  │ [☑] sub/SignalEngine.pine                                  │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  Output file: [ArpaBox_Indicator.pine ▼]                         │
│                                                                  │
│  [Cancel]                              [▶ Merge]                │
│                                                                  │
│  Chain: After merge → [☑ Convert to JS] [☐ Convert to MQ5]      │
```

---

### 6. Config

Two modes: **Form view** (friendly) and **Raw view** (direct TOML editing). Mirrors the wizard's Settings menu.

```
┌─────────────────────────────────────────────────────────────────┐
│  ⚙ Configuration                                                │
│                                                                  │
│  Mode: [● Form]  [○ Raw TOML]                                   │
│                                                                  │
│  ┌─ General ──────────────────────────────────────────────────┐  │
│  │ Default Platform:    [eToro ▼]                              │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Backtest Defaults ────────────────────────────────────────┐  │
│  │ Source:              [eToro ▼]                               │  │
│  │ Symbols:             [GOLD.24-7               ]             │  │
│  │ Period:              [1m ▼]                                 │  │
│  │ Count:               [1000      ]                           │  │
│  │ Capital:             [$10,000   ]                           │  │
│  │ Risk:                [1    ] %                              │  │
│  │ Max Trades:          [3    ]                                │  │
│  │ Session:             [strict ▼]                             │  │
│  │ Use Cache:           [☑]                                    │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ MetaTrader 5 ─────────────────────────────────────────────┐  │
│  │ Terminal Path:       [C:/Program Files/MT5/terminal64.exe] │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Pine Tools ───────────────────────────────────────────────┐  │
│  │ Pines Dir:           [scripts/pines/pine       ]            │  │
│  │ SubIndicators Dir:   [scripts/pines/pine/sub   ]            │  │
│  │ JS Output:          [scripts/pines/js          ]            │  │
│  │ MQL5 Output:         [scripts/pines/mq5        ]            │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Paths ────────────────────────────────────────────────────┐  │
│  │ Workspace Root:   <workspace-root>                            │  │
│  │ Logs Base:        logs/                                     │  │
│  │ Config File:      arpabox.local.toml                        │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌─ Environment Check ────────────────────────────────────────┐  │
│  │ Node.js:   v22.x    ✓                                      │  │
│  │ ArpaBox:   installed ✓                                      │  │
│  │ eToro API:  env vars set ✓                                  │  │
│  │ MT5:        not configured ○                                │  │
│  │ Yahoo:      available ✓                                     │  │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  [Discard Changes]                          [💾 Save]           │
└─────────────────────────────────────────────────────────────────┘
```

Raw TOML mode — Monaco editor with the active local override file:

```
│  Mode: [○ Form]  [● Raw TOML]                                   │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ 1  [general]                                               │  │
│  │ 2  default_platform = "etoro"                              │  │
│  │ 3                                                          │  │
│  │ 4  [backtest]                                              │  │
│  │ 5  source = "etoro"                                        │  │
│  │ 6  symbols = ["GOLD.24-7"]                                 │  │
│  │ 7  period = "1m"                                           │  │
│  │ 8  count = 1000                                            │  │
│  │ ...                                                        │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  [Discard Changes]                          [💾 Save]           │
```

---

### 7. Accounts

Manage trading account connections. Each platform can have multiple accounts (demo, real).

```
┌─────────────────────────────────────────────────────────────────┐
│  👥 Accounts                                                     │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │                                                            │  │
│  │  ┌─ eToro ─────────────────────────────────────────────┐   │  │
│  │  │                                                     │   │  │
│  │  │  Demo Account                                       │   │  │
│  │  │  Status: ● Connected                                │   │  │
│  │  │  Username: xarpa_demo                               │   │  │
│  │  │  Capital: $10,000                                   │   │  │
│  │  │  API Key: ••••••••••1234  [Show] [Test Connection]  │   │  │
│  │  │                                                     │   │  │
│  │  │  Real Account                                       │   │  │
│  │  │  Status: ○ Not configured                           │   │  │
│  │  │  [+ Configure]                                      │   │  │
│  │  │                                                     │   │  │
│  │  └─────────────────────────────────────────────────────┘   │  │
│  │                                                            │  │
│  │  ┌─ MetaTrader 5 ──────────────────────────────────────┐   │  │
│  │  │                                                     │   │  │
│  │  │  Status: ○ Not configured                           │   │  │
│  │  │  Terminal: not set                                  │   │  │
│  │  │  [+ Configure]                                      │   │  │
│  │  │                                                     │   │  │
│  │  └─────────────────────────────────────────────────────┘   │  │
│  │                                                            │  │
│  │  ┌─ TradingView ───────────────────────────────────────┐   │  │
│  │  │                                                     │   │  │
│  │  │  Status: ◐ Analysis only (no account needed)        │   │  │
│  │  │  Data via: Yahoo Finance                            │   │  │
│  │  │                                                     │   │  │
│  │  └─────────────────────────────────────────────────────┘   │  │
│  │                                                            │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ℹ Credentials are stored as environment variables, never in     │
│    config files. See docs for setup instructions.                │
└─────────────────────────────────────────────────────────────────┘
```

Account configuration dialog:

```
│  ┌─ Configure eToro Real Account ─────────────────────────────┐  │
│  │                                                             │  │
│  │  Environment variable names:                                │  │
│  │                                                             │  │
│  │  ETORO_API_KEY:     [________________________]              │  │
│  │  ETORO_API_SECRET:  [________________________]              │  │
│  │  ETORO_USERNAME:    [________________________]              │  │
│  │                                                             │  │
│  │  ⚠ These values will be set as environment variables        │  │
│  │    for the current session only. For persistence,           │  │
│  │    add them to your .env file or system env vars.           │  │
│  │                                                             │  │
│  │  [Cancel]      [Test Connection]      [Save to .env]       │  │
│  └─────────────────────────────────────────────────────────────┘ │
```

---

## Color Palette

| Element | Dark Theme | Purpose |
|---------|-----------|---------|
| Background | `#0d1117` | Main background (GitHub Dark) |
| Surface | `#161b22` | Cards, panels |
| Surface hover | `#1c2128` | Interactive element hover |
| Border | `#30363d` | Card borders, dividers |
| Text primary | `#e6edf3` | Main text |
| Text secondary | `#8b949e` | Labels, timestamps |
| Accent | `#58a6ff` | Active nav, links |
| Profit / OK | `#3fb950` | Green — positive P/L, success states |
| Loss / Error | `#f85149` | Red — negative P/L, errors |
| Warning | `#d29922` | Orange — approaching limits, pending |
| Info | `#58a6ff` | Blue — informational |
| Inactive | `#484f58` | Gray — stopped, not configured |

## Typography

| Element | Font | Size | Weight |
|---------|------|------|--------|
| Numbers/Data | `JetBrains Mono` | 14px | 500 |
| Body | `Inter` | 14px | 400 |
| Headers | `Inter` | 18–24px | 600 |
| Labels | `Inter` | 12px | 400 |
| Code/JSON/TOML | `JetBrains Mono` | 13px | 400 |

## Responsive Strategy

| Breakpoint | Layout |
|------------|--------|
| ≥ 1920px | Full layout, sidebar expanded, 4-column grids |
| 1366–1919px | Sidebar collapsed by default, 3-column grids |
| 1024–1365px | Sidebar icon-only, 2-column grids |
| < 1024px | Not supported (show "use a larger screen" message) |

---

## Interaction Patterns

1. **Confirmation dialogs**: Destructive actions (delete log, clean caches, clean all logs) require modal with explicit text ("Delete 12 backtest logs? This cannot be undone.")
2. **Loading states**: Skeleton screens for initial load, spinner for running operations (backtest, pine conversion)
3. **Console output**: Tool operations and backtests show a scrollable terminal-like output panel
4. **Error states**: Red inline banner for API errors, toast notifications for transient errors
5. **Empty states**: Helpful message + action ("No backtests yet. Run your first backtest →")
6. **Tooltips**: On all icons and status indicators
7. **Chain offers**: After tool execution (e.g., pine2js), offer follow-up actions ("Also convert to MQL5?")
8. **Pre-fill from config**: All forms pre-populate from the merged workspace defaults
9. **Keyboard shortcuts**: `Ctrl+1`–`Ctrl+7` = navigate sidebar items, `Esc` = close modal/dialog
