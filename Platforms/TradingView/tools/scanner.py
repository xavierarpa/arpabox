"""Scan multiple symbols for active ArpaBox signals.

Runs analyzer on a watchlist and filters by criteria:
- Active signals (A or B)
- Trend alignment
- Box quality (height, phase)
"""

from __future__ import annotations

from .analyzer import AnalysisResult, analyze
from .config import DEFAULT_WATCHLIST, ToolsConfig, load_config


def scan(
    symbols: list[str] | None = None,
    period: str = "5y",
    cfg: ToolsConfig | None = None,
    only_signals: bool = False,
    only_trend: str | None = None,
) -> list[AnalysisResult]:
    """Scan a watchlist and return analysis results.

    Parameters
    ----------
    symbols : list of symbols to scan (default: DEFAULT_WATCHLIST)
    only_signals : if True, filter to only symbols with active signals
    only_trend : filter by trend ("BULLISH" or "BEARISH")
    """
    cfg = cfg or load_config()
    symbols = symbols or DEFAULT_WATCHLIST
    results = []

    for sym in symbols:
        r = analyze(sym, period=period, cfg=cfg)
        if r.error:
            continue
        if only_signals and r.signal is None:
            continue
        if only_trend and r.trend != only_trend.upper():
            continue
        results.append(r)

    return results


def scan_report(results: list[AnalysisResult]) -> str:
    """Format scan results as a readable table."""
    if not results:
        return "No results matching filter criteria."

    lines = [
        "╔══════════════════════════════════════════════════════════════════════════╗",
        "║                     ArpaBox Scanner Results                             ║",
        "╠══════════════════════════════════════════════════════════════════════════╣",
    ]

    for r in results:
        trend_icon = "🟢" if r.trend == "BULLISH" else "🔴" if r.trend == "BEARISH" else "⚪"
        sig_icon = "⚡" if r.signal else "  "

        line = f"║ {sig_icon} {r.symbol:<10} {trend_icon} {r.trend:<10} Last: {r.last_price:>10.2f}  MA500: {r.ma500_value:>10.2f}"

        if r.active_box:
            line += f"  Box: [{r.active_box.bottom:.2f}–{r.active_box.top:.2f}]"
        lines.append(line)

        if r.signal:
            lines.append(
                f"║     → {r.signal.type} {r.signal.direction} "
                f"Entry: {r.signal.entry_price:.2f}  SL: {r.signal.sl_price:.2f}  "
                f"R:R {r.signal.risk_reward:.1f}"
            )

        if r.invalidation:
            lines.append(f"║     ⚠ INVALIDATED: {r.invalidation}")

    lines.append("╚══════════════════════════════════════════════════════════════════════════╝")
    return "\n".join(lines)
