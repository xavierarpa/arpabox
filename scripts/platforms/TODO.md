# Platforms Refactoring — TODO

## Status: ✅ COMPLETED

All phases executed. See CHANGELOG.md for details.

## Problem (resolved)

- ~~`tradingview/` is **not a trading platform**~~ — kept as-is (Option A), acknowledged as analysis-only
- ~~`yahoo/` folder exists but is **empty**~~ — Yahoo data lives in `core/arpabox/data/yahoo.py`, README added to `yahoo/`
- ~~eToro & MT5 share **80-90% identical CLI/config/backtest code**~~ — extracted to core
- ~~Yahoo Finance data fetcher lives inside `tradingview/`~~ — moved to `core/arpabox/data/yahoo.py`
- ~~`tradingview/llm_analyst.py` is a redundant thin wrapper~~ — deleted, inlined into `main.py`

---

## Duplication Map

| Code | eToro | MT5 | TradingView | Overlap |
|------|-------|-----|-------------|---------|
| `__main__.py` | ✓ | ✓ | ✓ | 100% identical (3 lines — keep as-is) |
| CLI argparse (`main.py`) | ~80 lines | ~75 lines | different | **90%** between eToro/MT5 |
| Config override logic (`main.py`) | 8 lines | 8 lines | — | **100%** between eToro/MT5 |
| Main event loop (`main.py`) | 15 lines | 15 lines | — | **95%** between eToro/MT5 |
| `parse_candles()` | ✓ | ✓ | different | **100%** between eToro/MT5 |
| `save_candles()` / `load_candles()` | ✓ | ✓ | — | **100%** between eToro/MT5 |
| `config.py` structure | EtoroKeys | MT5Keys | ToolsConfig | **70%** pattern (only Keys differ) |
| `execution/` managers | ✓ | ✓ | — | **0%** — correctly platform-specific |
| `lib/` clients | ✓ | ✓ | — | **0%** — correctly platform-specific |

---

## What's Already Well-Structured (Don't Touch)

- `execution/order_manager.py` — platform APIs too different, correctly subclass `OrderManagerBase`
- `execution/position_manager.py` — same, correctly subclass `PositionManagerBase`
- `lib/` clients — fundamentally different APIs (REST, COM/RPC, yfinance)
- Core framework — excellent abstraction with `ArpaBoxAgentBase`, strategy engines, backtest pipeline

---

## Phase 1: Extract Shared Code to Core ✅

### 1.1 — ✅ Candle parsing utilities → `core/arpabox/backtest/candle_parser.py`

Extract from both eToro/MT5 `backtest/data_downloader.py`:

```
parse_candles(raw) → list[Candle]     # identical in both, eToro has extra key fallbacks
save_candles(candles_raw, path)        # identical
load_candles(path) → list[dict]        # identical
```

Each platform keeps only `download_candles()` (API-specific).

### 1.2 — ✅ Shared CLI builder → `core/arpabox/cli.py`

Extract from both eToro/MT5 `main.py`:

```
build_bot_agent_parser(platform_name) → ArgumentParser    # 80+ duplicated lines
apply_config_overrides(cfg, args) → None                  # 8 identical lines
run_main(ArpaBoxAgentClass, run_backtest_fn, cfg, args)   # event loop + KeyboardInterrupt
```

Each platform's `main.py` reduces to:
1. Import shared CLI builder
2. Define `ArpaBoxAgent` (platform hooks only)
3. Define `run_backtest()` (data source only)
4. Call `run_main()`

### 1.3 — ✅ Config loader pattern → `core/arpabox/config_loader.py`

Optional — lower priority. Both eToro/MT5 `config.py` do:
1. Load `.env`
2. Build Keys dataclass
3. Call `load_params_and_instruments()`
4. Return combined config

Could extract: `load_platform_config(root, keys_class) → (keys, cfg)`

---

## Phase 2: Restructure TradingView + Yahoo ✅

### 2.1 — ✅ Move Yahoo Finance data layer → `core/arpabox/data/yahoo.py`

Move `tradingview/tools/data.py` → `yahoo/tools/data.py`:
- `fetch_candles(ticker, period, interval) → list[Candle]`
- `fetch_candles_range(ticker, start, end) → list[Candle]`
- `resample_to_4h(candles_1h) → list[Candle]`
- `get_latest_price(ticker) → dict`

Yahoo becomes a **data source platform** (no execution, just data).

### 2.2 — ✅ Reclassify TradingView as research tooling

Decision: **Option A** — keep in `platforms/tradingview/`, acknowledged as analysis-only.

### 2.3 — ✅ Remove `tradingview/tools/llm_analyst.py`

Deleted. Calls inlined into `main.py` using `arpabox.llm_analyst.LLMAnalyst` directly.

### 2.4 — ✅ TradingView's analysis tools depend on Yahoo data

Done. `tradingview/tools/data.py` and `config.py` now re-export from `arpabox.data.yahoo`.

---

## Phase 3: Polish ✅

### 3.1 — Symbol mapping consolidation → SKIPPED

Analyzed: three mappings serve fundamentally different purposes (eToro instrument_id, MT5 symbol names, Yahoo tickers). Keeping separate is correct.

### 3.2 — Backtest flow unification → SKIPPED

Analyzed: eToro and MT5 `run_backtest()` differ fundamentally (client lifecycle, caching, candle ordering, extra params). Only ~12 lines of shared boilerplate (LLM setup + pipeline call). Not worth abstracting.

---

## Summary

| # | Task | Status | Result |
|---|------|--------|--------|
| 1.1 | Extract candle parser to core | ✅ | `core/arpabox/backtest/candle_parser.py` |
| 1.2 | Extract shared CLI builder | ✅ | `core/arpabox/cli.py` |
| 1.3 | Extract config loader pattern | ✅ | `core/arpabox/config_loader.py` |
| 2.1 | Move Yahoo data to core | ✅ | `core/arpabox/data/yahoo.py` |
| 2.2 | Reclassify TradingView | ✅ | Option A — kept in `platforms/tradingview/` |
| 2.3 | Remove redundant llm_analyst wrapper | ✅ | Deleted, inlined into `main.py` |
| 2.4 | Update TradingView imports | ✅ | Re-exports from `arpabox.data.yahoo` |
| 3.1 | Symbol mapping consolidation | ⏭ SKIPPED | Different APIs need different IDs |
| 3.2 | Backtest flow unification | ⏭ SKIPPED | Differences too fundamental (~12 lines shared) |
