# pine2ts — UX Simulation

## Entry

```
? Tool > Pine Tools > pine2ts — Convert Pine Script → TypeScript
```

---

## Flow

### 1. Select .pine file

```
? Select Pine Script file
  > scripts/pines/pine/ArpaBox_Indicator.pine
    scripts/pines/pine/ArpaBox_Strategy.pine
```

### 2. Confirm output path

Output defaults to the same directory as the `.pine` file with a `.ts` extension.

```
ℹ Output: scripts/pines/ts/ArpaBox_Indicator.ts
? Confirm? (Y/n)
```

### 3. Conversion

```
⠋ Converting Pine Script → TypeScript...
✓ Converted → scripts/pines/ts/ArpaBox_Indicator.ts
```

### 4. Chain offers

```
? Export TypeScript runtime too? (Y/n)
  → Copies pine2ts/runtime.ts to the output directory as pine-runtime.ts
  ✓ Runtime → scripts/pines/ts/pine-runtime.ts

? Copy files to Angular project? (y/N)
  → Copies .ts + runtime to cockpit/frontend/src/app/indicators/
  ✓ Copied to cockpit/frontend/src/app/indicators/
```

---

## Pipeline

```
.pine file
   │ Lexer (pine_lib)
   ├── Tokens
   │ Parser (pine_lib)
   ├── AST (ast_nodes)
   │ Settings Extraction (pine_lib)
   ├── PineSettings (inputs + styles)
   │ Codegen TS (pine2ts)
   └── .ts file
       └── imports from pine-runtime.ts
```

---

## Generated Code Structure

```typescript
// Auto-generated from Pine Script v5 by pine2ts.
import { PineRuntime, Series, ... } from './pine-runtime';

// UDTs → interfaces + factory functions
export interface BoxState { ... }
function BoxState_new(...): BoxState { ... }

// User-defined Pine functions
function isSwingLow(rt: PineRuntime, lb: number): any { ... }

// Main bar-by-bar execution function
export function pineMain(rt: PineRuntime): void { ... }

// Embedded settings from indicator() declaration
export const PINE_SETTINGS: PineSettings = { ... };
```

---

## Angular Integration

```typescript
import { PineRuntime } from './pine-runtime';
import { pineMain, PINE_SETTINGS } from './ArpaBox_Indicator';

const rt = new PineRuntime(PINE_SETTINGS);
rt.run(candles, pineMain);

// Access results
console.log(rt.plots);   // Plot data for charts
console.log(rt.boxes);   // Box drawings
console.log(rt.lines);   // Line drawings
console.log(rt.labels);  // Label drawings
```

---

## Runtime Features

The `pine-runtime.ts` provides:

| Module | Description |
|--------|-------------|
| `PineRuntime` | Core runtime: OHLCV series, state, inputs, drawings, plots |
| `Series<T>` | Bar-indexed series with `.get(barsBack)` accessor |
| `ta` | Technical analysis: SMA, EMA, RSI, ATR, crossover, pivots |
| `color` | Named colors + `color.new(r, g, b, transp)` |
| `pineMath` | Math helpers (abs, max, min, round, sqrt, pow, log) |
| `array` | Array helpers (push, get, set, remove, size, last, from) |
| `_add/_sub/_mul/_div/_cmp` | na-safe arithmetic and comparison |

---

## CLI

```bash
# Convert .pine → .ts
python -m pine2ts convert indicator.pine
python -m pine2ts convert indicator.pine -o output.ts

# Export runtime
python -m pine2ts runtime -o pine-runtime.ts
```
