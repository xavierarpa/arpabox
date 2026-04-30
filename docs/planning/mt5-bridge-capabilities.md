# MT5 Bridge Capabilities And Extension Ideas

This document summarizes what the ArpaBox MT5 Bridge currently exposes, how the cockpit uses it today, and which additional features are realistic next steps.

## What The Bridge Is

The MT5 Bridge is an Expert Advisor that runs inside a MetaTrader 5 chart and exposes a small local HTTP API.

Its role is to let the Node.js backend talk to MT5 without needing a separate Python process per account.

Current source:

- `scripts/platforms/metatrader5/bridge/mql5/ArpaBox_Bridge.mq5`
- `scripts/platforms/metatrader5/bridge/mql5/include/ArpaBox/BridgeEndpoints.mqh`

## Current Bridge HTTP Endpoints

All routes are implemented in `BridgeEndpoints.mqh`.

### Core status

- `GET /api/health`
  - Returns `ok`, login, server, account name, company, terminal build.
  - Used for bridge liveness and account matching.

- `GET /api/account-info`
  - Returns balance, equity, margin, free margin, margin level, profit, leverage, trading permissions, and account metadata.
  - Used in the cockpit account detail and account summaries.

### Market and portfolio state

- `GET /api/positions`
  - Returns open positions.
  - Includes ticket, symbol, side, volume, open price, current price, SL, TP, profit, swap, magic, comment, open time.

- `GET /api/orders`
  - Returns pending orders only.
  - Includes ticket, symbol, order type, volume, entry price, SL, TP, magic, comment, setup time.

- `GET /api/symbol-info?symbol=XAUUSD`
  - Returns symbol metadata such as digits, point, spread, tick size, tick value, volume constraints, swap, and profit currency.

- `GET /api/tick?symbol=XAUUSD`
  - Returns the latest tick for a symbol.
  - Includes bid, ask, last, volume, time, and milliseconds timestamp.

### History

- `GET /api/history/deals?from=TIMESTAMP&to=TIMESTAMP`
  - Returns raw deal history from MT5 within a time range.
  - Includes entry type (`in`, `out`, `inout`), symbol, side, volume, price, profit, swap, commission, magic, comment, and time.
  - The cockpit now uses this to show recent closed MT5 trades in account detail.

### Trade actions

- `POST /api/close-position`
  - Body: `{ "ticket": 12345 }`
  - Closes one open MT5 position.

- `POST /api/close-all`
  - Closes all open MT5 positions in the terminal.

## Current Backend MT5 Surface

The backend adds management and orchestration around the Bridge.

Current routes in `cockpit/backend/src/api/mt5.ts`:

- `GET /api/mt5/terminals`
  - Lists provisioned MT5 portable instances.

- `GET /api/mt5/terminals/:accountId`
  - Returns one terminal's status plus bridge health when applicable.

- `POST /api/mt5/terminals/:accountId/provision`
  - Creates the portable terminal, deploys EA files, compiles the Bridge, writes config.

- `POST /api/mt5/terminals/:accountId/launch`
  - Launches the MT5 portable terminal.

- `POST /api/mt5/terminals/:accountId/stop`
  - Stops a managed portable terminal.

- `POST /api/mt5/shutdown-portables`
  - Graceful shutdown endpoint used by the CLI before forced backend termination.

## What The Cockpit Already Uses

### Accounts list

The Accounts page currently uses MT5 data for:

- bridge online or offline state
- equity
- unrealized PnL
- account environment inference
- read-only vs read-write detection

### Account detail

The MT5 account detail currently shows:

- account metrics: balance, equity, margin, free margin, leverage
- open positions
- pending orders
- close one position
- close all positions
- recent closed trades from deal history

## What Could Be Added Next

Below is a realistic roadmap ordered by value and complexity.

### 1. Closed trade analytics

This is the easiest extension because the raw history is already exposed.

Potential additions:

- cumulative realized PnL chart
- daily PnL summary
- win rate
- average win / average loss
- expectancy per trade
- breakdown by symbol
- breakdown by magic number
- breakdown by session or hour

Implementation cost: low to medium.

### 2. Richer MT5 history endpoints

The bridge currently exposes only deals. We could add:

- order history
- position lifecycle reconstruction
- realized trade grouping by position ID
- history filtered by symbol
- history filtered by magic
- paginated history instead of one large response

Implementation cost: medium.

### 3. Trade placement from the cockpit

Right now the Bridge can close trades, but not open them.

Possible additions:

- market buy or sell
- pending orders
- SL or TP modification
- partial close
- cancel pending order

This would make the cockpit operational, not just observational.

Implementation cost: medium.

Risk: higher than read-only features, because trade execution must be exact and guarded.

### 4. Symbol and session utilities

Useful low-risk helpers:

- list available symbols
- auto-detect broker symbol aliases
- session state endpoint
- market open or closed status
- spread monitor
- minimum stop distance helper
- lot sizing helper based on SL distance and risk percent

Implementation cost: low to medium.

### 5. Strategy visibility

If we want the cockpit to understand what the EA is doing, we can expose strategy-facing state:

- active box state
- current bias or trend filter
- active signal state
- pending setup levels
- risk model parameters currently in effect
- last strategy decision with reason

This is especially useful if `ArpaBox_EA_v1` remains separate from the Bridge. In that case we would either:

- extend the strategy EA to expose its own HTTP routes, or
- make the strategy EA write shared state that the Bridge can read.

Implementation cost: medium to high depending on architecture.

### 6. Terminal UX and operator features

These are operational quality-of-life features:

- open chart on symbol and timeframe
- switch symbol or timeframe on the active chart
- apply a predefined profile or template
- force chart cleanup
- show which EA is attached to which chart
- restart bridge from the cockpit

Implementation cost: low to medium.

### 7. Safety controls

Good candidates if the cockpit becomes more execution-oriented:

- account-level kill switch
- disable new trades but keep management active
- max spread guard
- max daily loss guard
- session whitelist
- symbol whitelist
- allow close-only mode

Implementation cost: medium.

### 8. Monitoring and diagnostics

Good for stability and debugging:

- bridge latency measurements
- terminal resource usage
- last successful bridge response time
- structured bridge error endpoint
- last compile status
- last terminal launch result
- chart inventory and EA inventory

Implementation cost: low to medium.

## Highest-Value Next Features

If the goal is maximum value with minimum complexity, the best next additions are:

1. MT5 realized PnL analytics from `history/deals`
2. grouped trade history by position or magic number
3. symbol utilities and spread monitor
4. order cancel and SL/TP modify actions
5. chart or terminal diagnostics page

## Features That Need More Design

These are possible, but should be designed before implementation:

- opening new trades from the cockpit
- exposing internal strategy state from `ArpaBox_EA_v1`
- multi-account synchronized trade actions
- full trade journal with grouped entries and exits
- persistent event streaming instead of request polling

## Current Limitations

- The Bridge is request-response HTTP only. It does not currently stream events.
- MT5 chart layout control is possible, but UI automation is less deterministic than data APIs.
- Deal history is raw MT5 history. For trader-friendly reporting, it should usually be grouped into higher-level trades.
- The strategy EA and the Bridge are still separate concepts. Strategy introspection is limited unless the strategy side also exposes state.

## Recommended Next Step

The best next implementation is a dedicated MT5 trade history and analytics block in account detail:

- recent closed trades
- realized PnL by day
- win rate
- best and worst trade
- symbol breakdown

That would leverage the history data already available with minimal bridge risk.