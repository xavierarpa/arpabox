---
description: 'Shows current bot status and open positions in MT5'
agent: agent
tools:
  - run_in_terminal
  - read_file
  - list_dir
  - metatrader5/*
---

The user wants to know the current trading status.

## Information to Gather

### 1. Active Bot
Check if a bot is running: look for active terminals with `-m tools` or relevant Python processes.

### 2. MT5 Account
Use `mcp_metatrader5_get_account_info` to show:
- Current balance
- Equity
- Used margin
- Floating Profit/Loss

### 3. Open Positions
Use `mcp_metatrader5_positions_get` to list open positions with:
- Symbol, direction (BUY/SELL)
- Entry price vs current price
- Current P&L
- Configured SL and TP

### 4. Pending Orders
Use `mcp_metatrader5_orders_get` to list pending limit orders.

### 5. Latest Logs
Read the most recent files in `logs/metatrader5/{environment}/` to show:
- Last analysis performed
- Last signals detected
- Last errors (if any)

## Response Format
Present everything in a clean, concise table format. Include relative timestamps ("5 min ago").
