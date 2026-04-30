# Free Resources from awesome-pinescript for ArpaBox

Source: https://github.com/pinecoders/awesome-pinescript

---

## High Relevance

### 1. TradingView-Screener (Python)
- **Repo**: https://github.com/shner-elmo/TradingView-Screener
- **Stars**: 896 | **License**: MIT | **Status**: Active (v3.1.0, Feb 2026)
- **What it is**: Python wrapper for TradingView's `/screener` endpoint. No scraping, direct API.
- **Features**:
  - 3000+ fields: OHLC, technical indicators, fundamentals
  - Timeframes: 1m, 5m, 15m, 30m, 1h, 2h, 4h, 1d, 1w, 1mo — mixable per field
  - SQL-like filtering with AND/OR: `col('relative_volume_10d_calc') > 1.2`
  - Markets: stocks, crypto, forex, CFDs, futures, bonds
  - Real-time data with TV session cookies (even free account)
- **Use in ArpaBox**: Pre-screener to filter instruments before applying BoxEngine. Scan forex pairs with highest relative volume during London/NY session.
- **Installation**: `pip install tradingview-screener`

### 2. ICT Killzones + Pivots [TFO] (Pine Script)
- **Link**: https://www.tradingview.com/script/nW5oGfdO-ICT-Killzones-Pivots-TFO/
- **Boosts**: 44K | **Open-source** | **Status**: Active (last update Mar 2025)
- **What it is**: ICT session identifier with highs/lows stored as extended pivots until invalidation.
- **Features**:
  - 5 killzones/sessions with customizable times and labels
  - Auto-adjusted pivots that extend until traded
  - Range table per session + averages
  - Killzone midpoints, D/W/M separators, open lines
  - Cutoff time for visual cleanup
- **Use in ArpaBox**: Direct reference to improve session detection in `ArpaBox_Indicator.pine`. Killzone pivots are conceptually identical to box extremes. The code can be used to add session context (London 09-10, NY 15:30-16:30) to boxes.

### 3. Digital Signal Processing Guide (alexgrover)
- **Link**: https://www.pinecoders.com/techniques/dsp/
- **License**: Free | **Author**: alexgrover (TradingView)
- **What it is**: Complete DSP guide applied to Pine Script with copy-paste implementations.
- **Techniques applicable to ArpaBox**:
  - **SNR** = `sma(input,length)/stdev(input,length)` → Box consolidation quality metric. High SNR = clean box.
  - **Period estimation** → Automatic lookback adaptation for boxes based on dominant cycle.
  - **Butterworth 3-pole** → Superior smoothing vs SMA for swing detection in BoxEngine.
  - **Band-pass** = `sma(input,length/2) - sma(input,length)` → Isolate frequency where boxes live.
  - **Reduced lag tip**: `2*input - input[length/2]` as input → Less lag on MA500 (macro filter).
  - **Gaussian FIR** → Symmetric filter for swing detection without phase distortion.
  - **White noise generator** → Useful for Monte Carlo simulations in backtesting.

### 4. TradingView-Webhook-Bot (Python)
- **Repo**: https://github.com/fabston/TradingView-Webhook-Bot
- **Stars**: 1.7K | **License**: MIT | **Dockerizable**
- **What it is**: Flask webhook receiver that sends TV alerts to Telegram, Discord, Slack, Twitter, Email.
- **Features**:
  - Channels enable/disable in config
  - Dynamic routing to different Telegram/Discord channels per alert
  - TV variable support: `{{close}}`, `{{ticker}}`, `{{exchange}}`
- **Use in ArpaBox**: Real-time notification layer. `ArpaBox_Strategy.pine` fires alert → webhook → Telegram. Remote monitoring of Signal A/B.
- **Setup**: Flask on VPS, configure webhook URL in TV alerts.

### 5. Liquidity Sentiment Profile (LuxAlgo) (Pine Script)
- **Link**: https://www.tradingview.com/script/asr7nOb2-Liquidity-Sentiment-Profile-LuxAlgo/
- **Free on TradingView** | **Open-source**
- **What it is**: Combines PRICE + VOLUME in anchored period profiles. Shows liquidity distribution and sentiment per price level.
- **Use in ArpaBox**: Validate consolidation boxes — a box with volume profile concentrated at Fibonacci levels (0.5, 0.618, 0.764) is more reliable than one with dispersed volume.

### 6. Quantium Signal (Python)
- **Repo**: https://github.com/quantium-ai/signal
- **Stars**: 11 | **License**: MIT | **Status**: Beta (v0.1.0-beta)
- **What it is**: Self-hosted SMTP server that intercepts TV alerts without Premium plan. Uses TV's "alternative email for alerts" field.
- **How it works**: Configure your domain DNS → install package → TV sends alert email → your server receives it → executes webhook.
- **Use in ArpaBox**: Free TV alerts without Essential subscription ($14.95/mo). **Risk**: very new with only 1 contributor.
- **Installation**: `pip install quantium-signal`

---

## Medium Relevance

### 7. tradingview-pinescript-indicators (collection)
- **Repo**: https://github.com/everget/tradingview-pinescript-indicators
- **Stars**: 809 | **License**: GPL-3.0
- **What it is**: Organized collection of Pine indicators: `trailing_stops/`, `volatility/`, `volume/`, `oscillators/`, `bands_and_channels/`.
- **Use in ArpaBox**: Reference for trailing stops (ArpaBox uses trailing with open TP) and volatility studies (complement to box width).

### 8. Pine Script VS Code Extension
- **Repo**: https://github.com/pine-language-tools/pine-script-visual-studio-code
- **Free** | VS Code Extension
- **What it is**: Syntax highlighting and features for Pine Script v5/v6 in VS Code.
- **Use in ArpaBox**: Improves DX when editing `ArpaBox_Indicator.pine` and `ArpaBox_Strategy.pine`.

### 9. Pine Coders Utils
- **Repo**: https://github.com/pinecoders/pine-utils
- **What it is**: Reusable snippets, tricks and tips for Pine Script.
- **Use in ArpaBox**: Quick reference for common Pine patterns.

### 10. Repainting Documentation
- **Link**: https://www.tradingview.com/pine-script-docs/en/v5/concepts/Repainting.html
- **What it is**: Official documentation on repainting in Pine Script.
- **Use in ArpaBox**: Audit that `ArpaBox_Indicator.pine` does not repaint. ArpaBox uses bar-confirmed data, but worth auditing `request.security()` and alert conditions.

---

## Free Educational Resources

| Resource | Link | Utility |
|----------|------|---------|
| PineCoders FAQ | https://www.pinecoders.com/faq_and_code/ | Solutions to common problems |
| Kodify tutorials | https://kodify.net/tradingview-programming-articles/ | Pine tutorials for all levels |
| PineCoders coding conventions | https://www.pinecoders.com/coding_conventions/ | Pine code style |
| Stack Overflow [pine-script] | https://stackoverflow.com/questions/tagged/pine-script | Q&A |
| Pine Script v6 Manual | https://www.tradingview.com/pine-script-docs/welcome/ | Official documentation |
