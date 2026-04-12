# Changelog

All notable changes to ArpaBox are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- New `VariantBoxEngine.pine` — bar-limited variant of BoxEngine that only processes the last N bars (configurable via `Bar Limit` input, default 500, 0 = no limit)
- Added `Bar Limit` input to `BoxEngine.pine` (default 0 = no limit, >0 = only last N bars)
- Detailed per-tool UX docs in `documentation/interfaces/wizard/ux/tools/`: `PINES2PINE_UX.md`, `PINE2PY_UX.md`, `PINE2MQ5_UX.md`, `DEPLOY_MT5_UX.md`, `CLEAN_UX.md`

### Changed
- Refactored `TOOLS_UX.md` into an index page linking to individual tool detail pages

### Fixed
- Fixed wizard `_execute()` in `wizard/backtest.py` — command builder now dispatches per platform: TV uses `backtest SYMBOLS --period`, eToro uses `bot backtest --symbol`, MT5 drops unsupported flags (`--indicator`, `--strategy`, `--no-cache`, `--symbol`)

### Changed
- Translated all Spanish text (comments, tooltips, input labels, section headers) to English in `scripts/pines/pine/ArpaBox_Strategy.pine`
- Translated all remaining Spanish comments to English in `backtest/visualize.py` — 3 Python comments + 72 JavaScript comments inside f-string HTML template
- Translated last remaining Spanish comments to English in `pine_lib/lexer.py` (10 comments), `pine_lib/parser.py` (2 comments), and `backtest/visualize.py` (1 Python + 10 JS comments inside f-string)
- Translated remaining Spanish comments/text to English in `pines2pine/merger.py`, `pine2mq5/codegen_mq5.py`, `metatrader5/tools/main.py`, and `pine_lib/parser.py`
- Translated all `.py` files from Spanish to English — comments, docstrings, inline comments, error messages, print statements, argparse help strings, LLM prompts, and UI strings across ~30 files in `scripts/tools/`, `scripts/core/arpabox/`, and `scripts/platforms/`
- Translated all Spanish text (docstring, comments, argparse help strings, print messages) to English in `scripts/platforms/etoro/tools/main.py`
- Translated all Spanish text (docstring, print messages) to English in `scripts/platforms/tradingview/tools/main.py`
- Translated all Spanish comments, docstrings, error messages, and section headers to English in `scripts/tools/pine2py/__init__.py`
- Translated all Spanish comments, docstrings, error messages, and CLI help strings to English in `scripts/tools/pine2py/cli.py`
- Translated all Spanish comments, docstrings, and section headers to English in `scripts/tools/pine2py/codegen.py`
- Translated all Spanish comments, docstrings, error messages, and section headers to English in `scripts/tools/pine2py/runtime.py`
- Translated all Spanish comments, docstrings, and error messages to English in `scripts/tools/pine2py/pine_engine.py`
- Translated all Spanish comments, docstrings, and inline comments to English in `scripts/tools/pine2mq5/codegen_mq5.py`
- Translated all Spanish comments, docstrings, error messages, and inline comments to English in `scripts/core/arpabox/analysis.py`
- Translated all Spanish print messages, comments, docstrings, and error messages to English in `scripts/core/arpabox/agent.py`
- Translated entire file to English (system prompt, evaluation prompts, method prompts, fallback values) in `scripts/core/arpabox/llm_analyst.py`
- Translated entire file to English (system prompt, signal evaluation prompts, market analysis prompts, print messages) in `scripts/core/arpabox/llm_bridge.py`
- Translated all Spanish text (docstrings, comments, print messages) to English in `scripts/tools/pines2pine/__init__.py`
- Translated all Spanish docstrings, UI strings, and comments to English in `wizard/logs_menu.py`
- Translated all Spanish docstrings, UI strings, error messages, and comments to English in `wizard/tools_menu.py`
- Translated all Spanish docstrings, UI strings, comments, summary table keys, and validator messages to English in `wizard/backtest.py`
- Translated Spanish comments to English in `backtest/candle_cache.py`
- Translated all Spanish comments, docstrings, error messages, and print messages to English in `backtest/runner.py`
- Translated Spanish JavaScript comments to English in `backtest/visualize.py`
- Translated all Spanish text (docstrings, comments, CLI help strings, print messages) to English in `scripts/tools/pines2pine/cli.py`
- Translated Spanish module docstrings to English in `scripts/tools/pine2py/__main__.py`, `scripts/tools/pine2mq5/__main__.py`, `scripts/tools/pines2pine/__main__.py`
- Translated Spanish inline comments to English in `scripts/tools/pine_lib/settings.py`
- Translated all Spanish docstrings, comments, and HTML attributes to English in `scripts/tools/pine2py/pine_viewer.py`
- Translated all Spanish docstrings, UI strings, argparse help, error messages, and comments to English in `scripts/core/arpabox/wizard/cli.py`
- Translated all Spanish docstrings, error messages, and comments to English in `scripts/core/arpabox/wizard/config.py`
- Translated Spanish docstring and comments to English in `scripts/platforms/etoro/tools/lib/instrument_cache.py`
- Translated Spanish docstrings to English in generated files `scripts/pines/py/ArpaBox_Strategy.py`, `scripts/pines/py/ArpaBox_Indicator.py`, `scripts/tools/pine2py/output_test.py`
- Translated all Spanish text (docstrings, comments, section headers, generated Pine Script header) to English in `scripts/tools/pines2pine/merger.py`
- Translated all comments, tooltips, input labels, and string options in `Scripts/pines/pine/SubIndicators/StructureEngine.pine` from Spanish to English
- Translated all comments, tooltips, and input labels in `Scripts/pines/pine/SubIndicators/PivotEngine.pine` from Spanish to English
- Translated all comments, tooltips, and input labels in `Scripts/pines/pine/SubIndicators/BoxEngine.pine` from Spanish to English

### Added

### Changed
- Translated all Spanish comments, tooltips, and labels to English in `Scripts/pines/pine/SubIndicators/BubbleEngine.pine`
- Initialized `CHANGELOG.md` with Keep a Changelog format and `[Unreleased]` section
- New instruction `changelog.instructions.md` — auto-update CHANGELOG on every code change
- New prompt `changelog.prompt.md` — on-demand entry generation from git history (`#changelog`)

### Changed
- Translated `documentation/interfaces/report/PINE_SETTINGS_EDIT.md` from Spanish to English
- Translated `documentation/interfaces/report/TRADEVIEWER_TECHNICAL.md` from Spanish to English
- Translated `documentation/interfaces/wizard/WIZARD_TODO.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/BACKTEST_UX.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/CONFIG_UX.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/OPERATE_UX.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/REPORTS_UX.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/TOOLS_UX.md` from Spanish to English

### Fixed

### Removed
