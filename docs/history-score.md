# History Score — Formula Explained

The **Score** column in the History table rates each closed trade on a single number.
Higher = better. Negative = losing trade.

---

## Formula

```
Score = (Return% / Hours) / √Leverage
```

Where:

| Variable | Definition |
|---|---|
| `Return%` | `netProfit / initialInvestment × 100` — percentage gained/lost on the invested margin |
| `Hours` | Trade duration in hours from open to close |
| `Leverage` | Multiplier applied (x1, x20, x100…) |

---

## Why these three ingredients?

### 1. Return% — Did you actually make money relative to what you risked?

```
Return% = netProfit / initialInvestment × 100
```

A trade with **+$7.41 profit on $100 invested** = **+7.41%**.  
A trade with **+$44.76 profit on $600 invested** = **+7.46%**.

Both look similar here — which is the point. Raw NET ($) is misleading when trade sizes differ. Return% normalizes by invested capital.

---

### 2. ÷ Hours — Was the capital tied up for a long time?

```
Rate = Return% / Hours
```

$7.46% in 7 days (168h) → **0.044%/h**  
$3.96% in 16 minutes (0.27h) → **14.80%/h**

A fast trade frees up capital sooner, so it scores higher per unit of time.  
Long trades are naturally penalized because capital is locked and opportunity cost accumulates.

---

### 3. ÷ √Leverage — Did you take a lot of risk to get there?

```
Risk factor = √Leverage
```

| Leverage | √Leverage | Effect |
|---|---|---|
| x1 | 1.00 | No penalty |
| x4 | 2.00 | Score halved |
| x20 | 4.47 | Score divided by ~4.5 |
| x100 | 10.00 | Score divided by 10 |

Leverage amplifies both profit AND risk. A x20 trade that returns 4% has actually moved only 0.2% in price — a tiny move could have wiped it.  
Using **√Leverage** (not Leverage itself) applies a **moderate, not extreme** penalty. It acknowledges that some leverage is normal in trading, without letting x1 and x20 trades score identically.

> Why √ and not plain Leverage?  
> If we divided by Leverage directly, a x20 trade would need to be 20× more profitable than a x1 trade to match it. That's too harsh — x20 on eToro GOLD is standard. √Leverage softens the penalty to a reasonable middle ground.

---

## Full example — two GOLD trades

### Trade A: SELL GOLD, 16 minutes, x20, +$1.98 on $49.98

```
Return%   = 1.98 / 49.98 × 100  = 3.96%
Hours     = 16min / 60           = 0.267h
Rate      = 3.96 / 0.267         = 14.83%/h
√Leverage = √20                  = 4.47
Score     = 14.83 / 4.47         ≈ +3.32
```

### Trade B: BUY GOLD, 2d 13h, x20, -$15.11 on $49.98

```
Return%   = -15.11 / 49.98 × 100 = -30.23%
Hours     = (2×24 + 13)          = 61h
Rate      = -30.23 / 61          = -0.495%/h
√Leverage = √20                  = 4.47
Score     = -0.495 / 4.47        ≈ -0.11
```

Trade A wins decisively: same leverage, similar invested amount, but closed in 16 minutes with profit. Trade B was slow and lost.

---

## What the score tells you

| Score range | Interpretation |
|---|---|
| `> +1.0` | Excellent — fast, profitable, low leverage |
| `+0.1 to +1.0` | Good — profitable but slower or more leveraged |
| `0 to +0.1` | Marginal — profitable but capital was tied up long |
| `< 0` | Losing trade |

---

## What the score does NOT capture

- **Stop-loss distance** — a trade with SL at 0.1% is much safer than one with SL at 5%, but both score the same if return and duration match. The score assumes you manage SL externally.
- **Market conditions** — a trade during high-volatility hours is riskier than the same trade during calm markets.
- **Partial fills / rollover fees** — fees are subtracted from `netProfit` so they are indirectly included, but rollover on multi-day trades is not separately penalized.
- **Normalization across the full dataset** — the score is absolute, not percentile-ranked. Compare trades within your own history, not across different accounts or strategies.

---

## Implementation reference

```typescript
// helpers used
durationHours(openDateTime, closeDateTime)   // → hours as float
tradeScore(trade)                            // → score or null

// formula
const returnPctPerHour = (netProfit / initialInvestment * 100) / hours;
const riskFactor       = Math.sqrt(Math.max(leverage || 1, 1));
const score            = returnPctPerHour / riskFactor;
```

Source: [account-detail.component.ts](../cockpit/frontend/src/app/pages/accounts/account-detail/account-detail.component.ts)
