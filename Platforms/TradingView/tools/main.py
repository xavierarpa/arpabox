"""ArpaBox TradingView Tools — CLI entry point.

Usage:
    python -m tools.main analyze GOLD
    python -m tools.main analyze GOLD BTC EURUSD
    python -m tools.main scan
    python -m tools.main scan --signals-only
    python -m tools.main backtest GOLD
    python -m tools.main backtest GOLD BTC --period 5y
    python -m tools.main compare GOLD BTC EURUSD SPX500
    python -m tools.main price GOLD BTC
    python -m tools.main ask "¿Cómo ves el oro hoy?"
    python -m tools.main debate "El oro va a 3000" --symbols GOLD SPX500
    python -m tools.main commentary
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .config import DEFAULT_WATCHLIST, load_config
from .analyzer import analyze, analyze_multi
from .scanner import scan, scan_report
from .backtester import run_backtest, backtest_comparison
from .data import get_latest_price
from .config import resolve_ticker


def cmd_analyze(args: argparse.Namespace) -> None:
    """Run ArpaBox analysis on one or more symbols."""
    cfg = load_config()
    symbols = args.symbols or DEFAULT_WATCHLIST

    for sym in symbols:
        result = analyze(sym, period=args.period, cfg=cfg)

        if result.error:
            print(f"\n❌ {sym}: {result.error}")
            continue

        print(f"\n{'='*70}")
        print(f"  ArpaBox Analysis: {result.symbol} ({result.ticker})")
        print(f"{'='*70}")
        print(f"  Last Price:  {result.last_price:.2f}")
        print(f"  MA500:       {result.ma500_value:.2f}")
        print(f"  Trend:       {result.trend}")
        print(f"  Candles:     {result.num_candles}")

        if result.active_box:
            b = result.active_box
            print(f"\n  Active Box:")
            print(f"    Range:     [{b.bottom:.2f} – {b.top:.2f}]  (height: {b.height:.2f})")
            print(f"    Phase:     {b.phase}")
            print(f"    Direction: {b.direction}")
            print(f"    Midpoint:  {b.midpoint:.2f}")

        if result.bubbles:
            print(f"\n  Bubbles ({len(result.bubbles)}):")
            for i, bu in enumerate(result.bubbles[:3]):
                print(f"    [{i+1}] {bu.bottom:.2f}–{bu.top:.2f} ({bu.phase})")

        if result.structure_summary:
            print(f"\n  Structure:   {result.structure_summary}")

        if result.signal:
            s = result.signal
            print(f"\n  ⚡ SIGNAL DETECTED")
            print(f"    Type:      {s.type}")
            print(f"    Direction: {s.direction}")
            print(f"    Entry:     {s.entry_price:.2f}")
            print(f"    SL:        {s.sl_price:.2f}")
            print(f"    R:R:       {s.risk_reward:.1f}")

        if result.invalidation:
            print(f"\n  ⚠ Invalidation: {result.invalidation}")

    # LLM opinion if available and requested
    if args.llm:
        from .llm_analyst import LLMAnalyst
        analyst = LLMAnalyst(cfg)
        if analyst.is_available():
            results = analyze_multi(symbols, period=args.period, cfg=cfg)
            valid = [r for r in results if not r.error]
            if valid:
                print(f"\n{'='*70}")
                print("  🤖 LLM Analyst Opinion")
                print(f"{'='*70}")
                for r in valid:
                    opinion = analyst.evaluate_setup(r)
                    print(f"\n  {r.symbol}: {opinion.opinion} (confianza: {opinion.confidence:.0%})")
                    print(f"  {opinion.analysis}")
                    if opinion.risks:
                        print(f"  Riesgos: {', '.join(opinion.risks)}")
                    if opinion.suggestion:
                        print(f"  Sugerencia: {opinion.suggestion}")
            analyst.close()
        else:
            print("\n⚠ LLM no disponible (Ollama no está corriendo)")


def cmd_scan(args: argparse.Namespace) -> None:
    """Scan watchlist for signals."""
    cfg = load_config()
    symbols = args.symbols if args.symbols else None
    results = scan(
        symbols=symbols,
        period=args.period,
        cfg=cfg,
        only_signals=args.signals_only,
        only_trend=args.trend,
    )
    print(scan_report(results))
    print(f"\n{len(results)} instruments analyzed")
    signals = [r for r in results if r.signal]
    if signals:
        print(f"⚡ {len(signals)} active signal(s)")


def cmd_backtest(args: argparse.Namespace) -> None:
    """Run backtest on one or more symbols."""
    cfg = load_config()

    if len(args.symbols) > 1:
        # Comparison mode
        print(backtest_comparison(args.symbols, period=args.period, cfg=cfg))
        return

    sym = args.symbols[0]
    print(f"Running backtest for {sym} (period: {args.period})...")

    result, metrics, mc, report_path = run_backtest(
        sym,
        period=args.period,
        start=args.start,
        end=args.end,
        cfg=cfg,
    )

    print(f"\n{'='*60}")
    print(f"  ArpaBox Backtest: {sym}")
    print(f"{'='*60}")
    print(f"  Trades:         {metrics.total_trades}")
    print(f"  Win Rate:       {metrics.win_rate:.1%}")
    print(f"  Net P&L:        {metrics.net_pnl:.2f}")
    print(f"  Profit Factor:  {metrics.profit_factor:.2f}")
    print(f"  Sharpe:         {metrics.sharpe_ratio:.2f}")
    print(f"  Max Drawdown:   {metrics.max_drawdown_pct:.1%}")
    print(f"  Expectancy:     {metrics.expectancy:.2f}")
    print(f"  Kelly:          {metrics.kelly_fraction:.3f}")
    print(f"\n  Monte Carlo ({mc.iterations:,} iterations):")
    print(f"    Median Equity:  {mc.median_final_equity:.2f}")
    print(f"    5th Percentile: {mc.p5_equity:.2f}")
    print(f"    95th Percentile:{mc.p95_equity:.2f}")
    print(f"    Prob. of Ruin:  {mc.prob_ruin:.2%}")

    if report_path:
        print(f"\n  Report: {report_path}")


def cmd_compare(args: argparse.Namespace) -> None:
    """Compare backtests across symbols."""
    cfg = load_config()
    print(f"Comparing {len(args.symbols)} symbols (period: {args.period})...\n")
    print(backtest_comparison(args.symbols, period=args.period, cfg=cfg))


def cmd_price(args: argparse.Namespace) -> None:
    """Get latest prices."""
    for sym in args.symbols:
        ticker = resolve_ticker(sym)
        quote = get_latest_price(ticker)
        if quote:
            chg = quote['change_pct']
            icon = "🟢" if chg > 0 else "🔴" if chg < 0 else "⚪"
            print(
                f"  {icon} {sym:<10} {quote['last_price']:>10.2f}  "
                f"({chg:+.2f}%)  "
                f"H: {quote['day_high']:.2f}  L: {quote['day_low']:.2f}  "
                f"52w: [{quote['year_low']:.2f} – {quote['year_high']:.2f}]"
            )
        else:
            print(f"  ❌ {sym}: no data")


def cmd_ask(args: argparse.Namespace) -> None:
    """Ask the LLM analyst a free-form question."""
    from .llm_analyst import LLMAnalyst
    cfg = load_config()
    analyst = LLMAnalyst(cfg)

    if not analyst.is_available():
        print("❌ LLM no disponible. Arranca Ollama: ollama serve")
        return

    # Optionally load context
    context = None
    if args.with_analysis:
        results = analyze_multi(args.with_analysis, cfg=cfg)
        context = {"analyses": [r.to_dict() for r in results if not r.error]}

    response = analyst.ask(args.question, context=context)
    print(f"\n🤖 Analyst:\n{response}")
    analyst.close()


def cmd_debate(args: argparse.Namespace) -> None:
    """Debate a trading thesis with the LLM."""
    from .llm_analyst import LLMAnalyst
    cfg = load_config()
    analyst = LLMAnalyst(cfg)

    if not analyst.is_available():
        print("❌ LLM no disponible. Arranca Ollama: ollama serve")
        return

    symbols = args.symbols or DEFAULT_WATCHLIST
    results = analyze_multi(symbols, cfg=cfg)
    valid = [r for r in results if not r.error]

    response = analyst.debate(args.thesis, valid)
    print(f"\n🤖 Debate:\n{response}")
    analyst.close()


def cmd_commentary(args: argparse.Namespace) -> None:
    """Get market commentary from the LLM."""
    from .llm_analyst import LLMAnalyst
    cfg = load_config()
    analyst = LLMAnalyst(cfg)

    if not analyst.is_available():
        print("❌ LLM no disponible. Arranca Ollama: ollama serve")
        return

    symbols = args.symbols or DEFAULT_WATCHLIST
    results = analyze_multi(symbols, cfg=cfg)
    valid = [r for r in results if not r.error]

    response = analyst.market_commentary(valid)
    print(f"\n🤖 Market Commentary:\n{response}")
    analyst.close()


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="arpabox-tv",
        description="ArpaBox TradingView Tools — Analysis, Backtesting & LLM Analyst",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    # analyze
    p_analyze = sub.add_parser("analyze", help="Run ArpaBox analysis on symbols")
    p_analyze.add_argument("symbols", nargs="*", help="Symbols to analyze (default: watchlist)")
    p_analyze.add_argument("--period", default="5y", help="Data lookback (default: 5y)")
    p_analyze.add_argument("--llm", action="store_true", help="Include LLM opinion")
    p_analyze.set_defaults(func=cmd_analyze)

    # scan
    p_scan = sub.add_parser("scan", help="Scan watchlist for active signals")
    p_scan.add_argument("symbols", nargs="*", help="Override watchlist")
    p_scan.add_argument("--period", default="5y")
    p_scan.add_argument("--signals-only", action="store_true", help="Only show symbols with signals")
    p_scan.add_argument("--trend", choices=["BULLISH", "BEARISH"], help="Filter by trend")
    p_scan.set_defaults(func=cmd_scan)

    # backtest
    p_bt = sub.add_parser("backtest", help="Backtest ArpaBox strategy")
    p_bt.add_argument("symbols", nargs="+", help="Symbol(s) to backtest")
    p_bt.add_argument("--period", default="5y")
    p_bt.add_argument("--start", help="Start date YYYY-MM-DD")
    p_bt.add_argument("--end", help="End date YYYY-MM-DD")
    p_bt.set_defaults(func=cmd_backtest)

    # compare
    p_cmp = sub.add_parser("compare", help="Compare backtests across symbols")
    p_cmp.add_argument("symbols", nargs="+", help="Symbols to compare")
    p_cmp.add_argument("--period", default="5y")
    p_cmp.set_defaults(func=cmd_compare)

    # price
    p_price = sub.add_parser("price", help="Get latest prices")
    p_price.add_argument("symbols", nargs="+", help="Symbols to check")
    p_price.set_defaults(func=cmd_price)

    # ask
    p_ask = sub.add_parser("ask", help="Ask the LLM analyst a question")
    p_ask.add_argument("question", help="Your question")
    p_ask.add_argument("--with-analysis", nargs="*", help="Include analysis of these symbols")
    p_ask.set_defaults(func=cmd_ask)

    # debate
    p_debate = sub.add_parser("debate", help="Debate a trading thesis with the LLM")
    p_debate.add_argument("thesis", help="Your thesis to debate")
    p_debate.add_argument("--symbols", nargs="*", help="Symbols for context")
    p_debate.set_defaults(func=cmd_debate)

    # commentary
    p_comm = sub.add_parser("commentary", help="Get LLM market commentary")
    p_comm.add_argument("--symbols", nargs="*", help="Override watchlist")
    p_comm.set_defaults(func=cmd_commentary)

    args = parser.parse_args()

    # Split space-separated symbols from VS Code launch input
    if hasattr(args, "symbols") and args.symbols:
        args.symbols = [s for sym in args.symbols for s in sym.split() if s]

    args.func(args)


if __name__ == "__main__":
    main()
