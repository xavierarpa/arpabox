# ArpaBox_Strategy.mq5 — Demo Deployment Test

This is a manual checklist for verifying the auto-generated MT5 EA (`scripts/pines/mq5/experts/ArpaBox_Strategy.mq5`) trades correctly and respects risk management on a **MT5 demo account**.

The EA currently compiles cleanly (0 errors / 44 warnings).

## 1. Pre-Flight

- [ ] MT5 terminal installed and connected to a **demo broker account** with at least 1000 USD virtual balance.
- [ ] Symbol available: `XAUUSD` (or override via input). Spread ≤ 30 points.
- [ ] Repo regenerated and EA copied to `MQL5/Experts/ArpaBox/`. Use the VS Code task **"Deploy to MT5"** which runs `node packages/tools/regen-mq5.mjs` and copies into the MT5 data folder.
- [ ] `MAGIC_NUMBER = 202604` matches the value in any companion bot (TS strategy bridge) so positions stay segregated.

## 2. Compile in MetaEditor

```powershell
$me = "C:\Program Files\MetaTrader 5\MetaEditor64.exe"
$src = "<MT5_DATA>\MQL5\Experts\ArpaBox\ArpaBox_Strategy.mq5"
Start-Process -FilePath $me -ArgumentList "/compile:`"$src`"","/log" -Wait
Get-Content "$src.log" -Encoding Unicode | Select-Object -Last 3
```

Expected: `Result: 0 errors, 44 warnings`.

## 3. Strategy Tester Smoke Run

1. Open **View → Strategy Tester** (Ctrl+R).
2. Select expert `ArpaBox/ArpaBox_Strategy`, symbol `XAUUSD`, timeframe `M1`.
3. Date range: last 14 days. Modeling: "Every tick based on real ticks".
4. Run.

Pass criteria:
- [ ] At least one trade is opened and closed.
- [ ] No "OrderSend error" in the Journal tab.
- [ ] Equity curve does not flatline at zero (would indicate logic short-circuit).
- [ ] Per-trade risk in the report is ≤ 1% of starting balance (matches `MaxRiskPct` input).

## 4. Live Demo Attach

1. Drag `ArpaBox_Strategy` onto an `XAUUSD,M1` chart.
2. In the Inputs tab, confirm:
   - `MaxRiskPct = 1.0`
   - Session inputs cover London (09:00–10:00 UTC) and New York (15:30–16:30 UTC) sessions.
3. **Allow algo trading** (Ctrl+E, must be on).
4. Smile face on the chart top-right confirms EA is live.

## 5. Walk-Forward Verification (24h)

Leave attached for ~24h on demo and verify in **Toolbox → Trade / History**:

- [ ] At least one trade was opened during a configured session window.
- [ ] Stop-loss is at the box extreme (compare with the indicator overlay if loaded simultaneously).
- [ ] Take-profit / trailing stop is honored — no trade exits at the entry price unless trailing stop was hit.
- [ ] **No trades opened outside session windows** (timestamp filter in History).
- [ ] **Risk per trade in money terms ≤ 1% of pre-trade equity** (compute from journal entries).
- [ ] No "not enough money" / "invalid stops" rejections in the Experts tab.

## 6. Failure Modes To Watch

| Symptom | Likely Cause | Where To Look |
| --- | --- | --- |
| EA shows :( on chart | Algo trading disabled or compile failed | Toolbar → AutoTrading button |
| Orders rejected: "invalid stops" | SL/TP too close to bid/ask | Broker `SYMBOL_TRADE_STOPS_LEVEL` |
| Zero trades over 24h | Sessions misconfigured / market closed | Inputs tab + market schedule |
| Lot size 0 | Risk math underflow on micro accounts | Increase demo balance or lower `MinLot` symbol info |
| Multiple positions stacked | `MAGIC_NUMBER` overlap with another EA | Tools → Options → Experts (close other EAs) |

## 7. Sign-Off

When all boxes above are checked on a real demo account for 24h, mark the original TODO entry as resolved. Save the Strategy Tester report HTML to `docs/screenshots/ea-demo-test/`.
