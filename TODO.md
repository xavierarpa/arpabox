# TODO ArpaBox

## Priority
- [ ] Improve .pine quality (work with AI feeding it object JSONs to refine their movements)
- [ ] Verify pine2mq5 generates correctly, both indicator and expert (i.e. strategy)
- [ ] Test that it trades correctly and handles risk management

## Bugs / Incomplete
- [ ] Etoro: `_modify_sl()` in `position_manager.py` is a stub with only `pass` — implement SL update
- [ ] pine2mq5: Tuple unpacking not implemented (`codegen_mq5.py:745`) — generates only a TODO comment

## Testing
- [ ] Create test infrastructure (`pytest`) — there's not a single test in the project
- [ ] Unit tests for the core: BoxEngine, BubbleEngine, StructureEngine, signals
- [ ] Unit tests for the pine2py and pine2mq5 converters
- [ ] Integration tests for execution managers (Etoro, MT5)

## Documentation
- [ ] Create README.md with quickstart guide (installation, configuration, usage)
- [ ] Create `.env.example` with required environment variables per platform
- [ ] Document the API/CLI for each platform

## TradingView
- [ ] Create `config/parameters.json` + `config/instruments.json` (like Etoro and MT5 have)
- [ ] Create `requirements.txt` (uses yfinance, etc. but not declared)

## CI/CD
- [ ] Configure GitHub Actions: lint (ruff/flake8) + tests on each push/PR
- [ ] Automate MT5 deploy in CI (or at least validate compilation)

## Future Improvements
- [ ] Web dashboard to monitor trades in real-time (demo and real)
- [ ] Telegram/Discord alerts when signals are detected or positions are opened
- [ ] Automated walk-forward optimization with backtest data
- [ ] Cross-platform comparison: same instruments on Etoro vs MT5 to validate consistency

## Trade Viewer (Cockpit Frontend)
- [ ] **Symbol selector redesign**: Replace current symbol dropdown with action-based grouping.
  Each item should display the action name (e.g. `XAUUSD`) with the trade count and total P&L
  result (e.g. `XAUUSD (5 trades, +32.50)`). Selecting an action should filter the trade list
  to show only trades for that symbol/action. The trade dropdown then shows the filtered trades.
