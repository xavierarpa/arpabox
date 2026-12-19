# ArpaBox

ArpaBox is a multi-platform automated trading system (eToro, MetaTrader 5, TradingView) built around a proprietary strategy based on consolidation box detection, bubbles, and market structure.

## Documentation

- **Theory:** [Arpa Box Theory v4 (PDF)](docs/Arpa%20Box%20Theory%20v4.pdf)
- **Strategy:** [ArpaBox_Strategy.pine](scripts/pines/pine/ArpaBox_Strategy.pine)
- **Box engine strategy:** [ArpaBox_BoxEngine_Strategy.pine](scripts/pines/pine/ArpaBox_BoxEngine_Strategy.pine)
- **History score:** [history-score.md](docs/history-score.md)

## How to install

### Requirements

- Node.js 22 or newer (npm is included)
- Python 3.11+ and the MetaTrader 5 terminal, only if you use the MT5 bridge
- An eToro API key and user key, only if you trade on eToro

### 1. Install dependencies

Install and build the shared packages (the Cockpit backend and CLI import their compiled `dist/` output), then install the Cockpit and the CLI:

```bash
cd packages/core && npm install && npm run build && cd ../..
cd packages/etoro && npm install && npm run build && cd ../..
cd packages/metatrader5 && npm install && npm run build && cd ../..
cd packages/tradingview && npm install && npm run build && cd ../..
cd packages/tools && npm install && npm run build && cd ../..
cd cockpit/backend && npm install && cd ../..
cd cockpit/frontend && npm install && cd ../..
cd cli && npm install && cd ..
```

### 2. Configure credentials

Copy the placeholder templates and fill them in locally. These local files are git-ignored and must never be committed:

```bash
cp scripts/platforms/etoro/config/.env.example scripts/platforms/etoro/config/.env
cp scripts/platforms/metatrader5/config/.env.example scripts/platforms/metatrader5/config/.env
```

### 3. Run the Cockpit

The Cockpit is a Hono backend (port 8000) with an Angular frontend. Start both, each in its own terminal:

```bash
# Terminal 1: backend
cd cockpit/backend
npm run dev

# Terminal 2: frontend
cd cockpit/frontend
npm start
```

Then open the URL printed by `ng serve` (usually `http://localhost:4200`). The frontend proxies `/api` requests to the backend.

### 4. Use the CLI wizard

The CLI provides an interactive menu for backtests and other tasks:

```bash
cd cli
npm run dev
```

## Screenshots

### Equilibrium zones and breakouts

![Equilibrium zones 1](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-03-29%20at%2021.25.48.jpeg)
![Equilibrium zones 2](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-03-30%20at%2016.20.42.jpeg)
![Equilibrium zones 3](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-03-30%20at%2017.28.56.jpeg)
![Equilibrium zones 4](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-03-30%20at%2022.30.03.jpeg)
![Equilibrium zones 5](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-03-30%20at%2022.48.44.jpeg)
![Equilibrium zones 6](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-03-30%20at%2023.29.15.jpeg)
![Equilibrium zones 7](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-04-01%20at%2017.48.09.jpeg)
![Equilibrium zones 8](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-04-02%20at%2022.16.08.jpeg)
![Equilibrium zones 9](docs/screenshots/equilibrium_zones_breakouts/WhatsApp%20Image%202026-04-11%20at%2014.14.30.jpeg)

### Liquidity extraction

![Liquidity extraction 1](docs/screenshots/liquidity_extraction/WhatsApp%20Image%202026-03-31%20at%2013.35.46.jpeg)
![Liquidity extraction 2](docs/screenshots/liquidity_extraction/WhatsApp%20Image%202026-03-31%20at%2013.40.44.jpeg)

### Fractal

![Fractal](docs/screenshots/fractal/WhatsApp%20Image%202026-03-30%20at%2000.44.00.jpeg)

### Trailing stop

Trailing stop management on a live GOLD trade:

![Trailing stop on GOLD](docs/screenshots/trailing/trade_6_GOLD.24-7.png)

## License

Released under the [MIT License](LICENSE).
