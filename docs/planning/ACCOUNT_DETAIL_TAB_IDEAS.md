# Account Detail Tab Ideas

This document collects possible new tabs for the account detail page beyond the current `General` and `Analytics` tabs.

## Current Tabs

1. `General`
   - Open positions
   - Pending orders
   - Closed trade history
   - Operational account controls

2. `Analytics`
   - Allocation and concentration charts
   - Closed trade outcome
   - Session performance
   - Equity overview
   - Symbol P&L
   - Heatmap
   - Detailed daily summary

## Candidate Tabs

### Risk

Purpose: show whether the account is currently exposed in a healthy or dangerous way.

Potential content:

1. Risk budget used today, this week, and this month.
2. Open risk by symbol.
3. Positions without stop loss.
4. Maximum potential loss if all stop losses are hit.
5. Worst-case loss as a percentage of equity.
6. Leverage exposure by instrument.
7. Correlated exposure groups, such as metals, indices, crypto, stocks, and forex.
8. Risk rule status cards, such as pass, warning, or breach.
9. Stop loss quality table, including missing stops, protective stops, and stops that are too far away.
10. Daily drawdown guard, showing distance to the account's maximum allowed daily loss.

Why it could be useful:

This tab would make the account detail page useful before a trade is opened, not only after trades have closed.

### Performance

Purpose: focus on trading quality and profitability over time without mixing in current open exposure.

Potential content:

1. Profit factor.
2. Expectancy per trade.
3. Average R multiple if risk data is available.
4. Average win and average loss trend.
5. Win rate by week and month.
6. Best and worst trade table.
7. Best and worst day table.
8. Streaks, including current streak, best win streak, and worst loss streak.
9. Rolling 7-day and 30-day realized P&L.
10. Performance by trade duration.

Why it could be useful:

This would separate deep performance review from visual analytics. The `Analytics` tab can stay chart-focused, while `Performance` can become metric- and table-focused.

### Journal

Purpose: connect trades with notes, decisions, screenshots, and post-trade review.

Potential content:

1. Daily journal entries.
2. Notes attached to individual trades.
3. Screenshot attachments or TradingView chart links.
4. Trade rationale fields, such as setup, trigger, invalidation, and exit reason.
5. Emotional state or discipline tags.
6. Mistake tags, such as early entry, late exit, no stop, revenge trade, or oversizing.
7. Review status, such as pending, reviewed, or lesson extracted.
8. Filters by symbol, session, setup, result, and date.
9. A compact timeline of trading decisions.
10. Exportable weekly review summary.

Why it could be useful:

The account detail page would become a place to improve behavior, not only monitor numbers.

### Sessions

Purpose: analyze how the account behaves across market sessions and trading windows.

Potential content:

1. London session summary.
2. New York session summary.
3. Asia session summary.
4. Off-hours summary.
5. Session win rate.
6. Session profit factor.
7. Session average trade result.
8. Session heatmap by weekday and hour.
9. Session compliance with configured trading windows.
10. Trades opened outside allowed windows.

Why it could be useful:

ArpaBox already has session rules. A dedicated tab would make it easier to detect whether the user is trading in the right windows.

### Symbols

Purpose: inspect account behavior by instrument.

Potential content:

1. Symbol leaderboard by net P&L.
2. Symbol leaderboard by profit factor.
3. Symbol win rate.
4. Symbol average result.
5. Symbol exposure and concentration.
6. Open positions grouped by symbol.
7. Closed trades grouped by symbol.
8. Best and worst symbol over the selected history window.
9. Symbol-level drawdown.
10. Symbol notes, such as preferred session or strategy suitability.

Why it could be useful:

This would make it easier to decide which instruments deserve more or less attention.

### Rules

Purpose: show whether current behavior matches the ArpaBox trading plan.

Potential content:

1. Maximum risk per trade rule.
2. Session rule compliance.
3. Stop loss required rule.
4. Maximum number of simultaneous positions.
5. Maximum exposure by symbol.
6. Maximum daily loss guard.
7. Maximum weekly loss guard.
8. News filter status.
9. Trading disabled reasons.
10. A rule audit log with pass, warning, and breach states.

Why it could be useful:

This tab would act like a cockpit checklist before trading and a compliance report after trading.

### News

Purpose: connect account exposure with economic calendar risk.

Potential content:

1. Upcoming high-impact events.
2. Events relevant to currently open symbols.
3. Event severity.
4. Time until next event.
5. Positions exposed to upcoming events.
6. Suggested no-trade window around events.
7. Historical trades that occurred near news events.
8. News impact summary by currency or instrument.
9. Filter by severity, currency, and date.
10. Calendar source status.

Why it could be useful:

The existing Economic Calendar page is global. A `News` tab inside account detail would make it account-aware.

### Automation

Purpose: show what bots, bridges, and platform integrations are doing for this account.

Potential content:

1. Connection status by platform.
2. MT5 bridge status.
3. WebSocket stream status.
4. Last sync time.
5. Last order action.
6. Last error.
7. Strategy enabled or disabled status.
8. Dry-run, demo, or real mode indicators.
9. Recent automation logs filtered to this account.
10. Quick actions such as refresh, reconnect, or deploy where appropriate.

Why it could be useful:

This would reduce the need to jump between logs, platform pages, and account detail when diagnosing automation behavior.

## Recommended First Tabs

1. `Risk`
   - Highest practical value because it helps prevent account damage.

2. `Performance`
   - Natural extension of the current analytics work, but more focused and less chart-heavy.

3. `Rules`
   - Strong fit for ArpaBox because the project already has explicit trading constraints.

4. `News`
   - Useful once the Economic Calendar is stable enough to connect with account exposure.

## Suggested Tab Structure

If too many tabs become visually heavy, consider this order:

1. `General`
2. `Risk`
3. `Analytics`
4. `Performance`
5. `Journal`
6. `Rules`

Optional tabs that could be added later:

1. `Symbols`
2. `Sessions`
3. `News`
4. `Automation`

## Notes

The strongest immediate candidate is `Risk`, because it complements the existing `General` and `Analytics` tabs without duplicating them. `General` answers what is open, `Analytics` answers what happened, and `Risk` would answer what can go wrong next.