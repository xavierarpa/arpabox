# Trade Viewer — Pine Integration Diagnosis

> Full analysis of why Pine indicators fail to render correctly in Trade Viewer.
> No code changes yet — this document enumerates **every** defect and
> architectural gap found in the chain: `.pine` → `pine2js` → `pine-runtime` →
> `PineEvaluatorService` → `ChartManager` → primitives.

**Sources reviewed**
- [packages/tools/src/pine2js/codegen-js.ts](packages/tools/src/pine2js/codegen-js.ts)
- [pine-runtime.ts](pine-runtime.ts)
- [cockpit/backend/src/api/pines.ts](cockpit/backend/src/api/pines.ts)
- [cockpit/frontend/src/app/pages/logs/trade-viewer/](cockpit/frontend/src/app/pages/logs/trade-viewer)
- [scripts/pines/pine/subindicators/](scripts/pines/pine/subindicators)
- [scripts/pines/js/subindicators/](scripts/pines/js/subindicators)

---

## 1. Executive summary of user-visible symptoms

| Indicator | Observed behaviour | Root cause layer |
|---|---|---|
| MovingAverage | ✅ Works (MA line renders) | — |
| BoxEngine | ⚠ Renders boxes, but input changes don't update; stale artifacts persist when switching to other indicators | Silent-error fallback + no feedback |
| PivotEngine | ❌ Nothing visible on chart even with toggles ON | `plotshape` never rendered; silent evaluation path |
| StructureEngine | ❌ Red error: `ReferenceError: COL_INIT is not defined` | **`pine2js` codegen bug** |

The **"BoxEngine pinta mal"** perception is explained by two compounding issues:
(a) when switching indicators, a failed evaluation leaves the previous
indicator's artifacts on-screen, so BoxEngine boxes appear "stuck" under a
PivotEngine/StructureEngine selection; (b) there is no visible spinner /
success indication, so the user cannot distinguish "evaluated and empty"
from "failed silently" from "still evaluating".

---

## 2. CRITICAL bugs (must fix to get anything working)

### 2.1 `pine2js` — `collectIdents` skips switch-case bodies

**File**: [packages/tools/src/pine2js/codegen-js.ts](packages/tools/src/pine2js/codegen-js.ts) (around line 844)

**Evidence**

The helper `collectIdents(node, out)` walks a user-function body and collects
every `Identifier` referenced inside, so that top-level names (e.g.
`COL_HH`, `i_showLK`) can be injected at the start of the generated JS
function as `let COL_HH = rt.state['COL_HH']`.

The walker recurses into:
1. Any property whose value is a `Node` (has `kind`).
2. Any array of `Node`s.
3. **Arrays of arrays** — but only one level deep: for each `sub` it checks
   `'kind' in sub`. It never recurses into a second-level nested array.

`SwitchStmt.cases` is typed as `Array<[Expr | null, Stmt[]]>`. Each entry is
a 2-tuple `[cond, body]`. When the walker hits `cases`, it iterates the
outer array, finds that each item is another array (the tuple), iterates
again — the first element is an `Expr` Node (OK), but the **second element
is `Stmt[]` which is itself an Array**. `Array.isArray(stmtList)` is true,
`'kind' in stmtList` is false → skipped. Every identifier inside a switch
case body becomes invisible to the injector.

**Consequence**

`StructureEngine.pine` contains:

```pine
f_colForCls(_cls) =>
    switch _cls
        "HH" => COL_HH
        "HL" => COL_HL
        "LH" => COL_LH
        "LL" => COL_LL
        => COL_INIT
```

Generated JS (see [scripts/pines/js/subindicators/StructureEngine.js](scripts/pines/js/subindicators/StructureEngine.js#L23)):

```js
function f_colForCls(rt, _cls) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  const _sw = _cls;
  if (_sw === 'HH') { return COL_HH; }   // <-- ReferenceError
  else if (_sw === 'HL') { return COL_HL; }
  else if (_sw === 'LH') { return COL_LH; }
  else if (_sw === 'LL') { return COL_LL; }
  else { return COL_INIT; }
}
```

No `let COL_HH = rt.state['COL_HH']` preamble is emitted, because
`collectIdents` never saw those identifiers.

Compare with sibling helpers like `f_drawLink` / `f_labelH` (which use
`if` statements, not `switch`) — they correctly get the preamble
`let i_showLK = rt.state['i_showLK'];`.

**Impact**
- StructureEngine throws on every bar → red banner, no artifacts.
- Any future Pine indicator using `switch` with captured top-level vars
  will fail the same way.

---

### 2.2 `PineEvaluatorService` — `plotshape` output is dropped

**File**: [cockpit/frontend/src/app/pages/logs/trade-viewer/services/pine-evaluator.service.ts](cockpit/frontend/src/app/pages/logs/trade-viewer/services/pine-evaluator.service.ts)

**Evidence**

`PineRuntime.run()` returns `{ boxes, lines, labels, plots, plotShapes, plotMeta, ... }`. The evaluator only forwards 4 of these:

```ts
return {
  boxes: ...,
  lines: ...,
  labels: ...,
  plots: this.convertPlots(...),
};
```

`plotShapes` is completely discarded. `ChartManager.setPineArtifacts()`
consequently has no way to render it, and the `PineArtifacts` type in
[models/trade-viewer.models.ts](cockpit/frontend/src/app/pages/logs/trade-viewer/models/trade-viewer.models.ts) has no `plotShapes` field at all.

**Consequence**

PivotEngine draws raw pivot triangles with `plotshape(...)` (lines 303-305
of [PivotEngine.pine](scripts/pines/pine/subindicators/PivotEngine.pine#L303)).
Even with `Show Raw Pivots = ON`, nothing is painted.

Any Pine indicator that uses `plotshape`/`plotchar`/`plotarrow` is
effectively invisible in Trade Viewer.

---

### 2.3 `trade-viewer.component.ts` — silent-error UX makes every bug look like "nothing happened"

**File**: [cockpit/frontend/src/app/pages/logs/trade-viewer/trade-viewer.component.ts](cockpit/frontend/src/app/pages/logs/trade-viewer/trade-viewer.component.ts)

**Evidence (three distinct defects under the same heading)**

#### 2.3.a Failed evaluation keeps stale artifacts on-screen

```ts
private evaluateSelectedPine(): void {
  ...
  try {
    const artifacts = this.pineEvaluator.evaluate(js, candles, this.pineInputValues());
    this.pineArtifacts.set(artifacts);
    if (this.pineVisible()) this.chartManager.setPineArtifacts(artifacts);
    ...
  } catch (err) {
    this.error.set(`Pine evaluation error: ${err}`);
    // <-- artifacts signal NOT cleared, chart NOT cleared
  }
}
```

When evaluation throws (e.g. StructureEngine), the previously rendered
artifacts remain attached. The user switches from BoxEngine → StructureEngine,
sees BoxEngine's boxes still drawn, sees a red error banner, and concludes
"BoxEngine is drawing wrong things under StructureEngine".

#### 2.3.b No spinner / no "evaluating" state

There is a `loading` signal, but it is only set by candle loading
(`loadSymbolData`). `evaluateSelectedPine()` is synchronous but can take
100–500 ms on longer series; there is no UI indication that inputs are
being processed.

#### 2.3.c Error signal is "sticky" and global

`this.error` is a single signal used for candles errors, symbols errors,
pine parse errors, and evaluation errors. Once set, it persists until the
next successful full reload. Fixing inputs or reloading the Pine does not
clear it.

---

### 2.4 `ChartManager.setPineArtifacts` is called **twice** on initial load

**File**: [cockpit/frontend/src/app/pages/logs/trade-viewer/trade-viewer.component.ts](cockpit/frontend/src/app/pages/logs/trade-viewer/trade-viewer.component.ts) inside `loadSymbolData`.

```ts
this.pineArtifacts.set(data.pine_artifacts);   // from backend pre-computed
this.buildChart(data.candles);                 // attaches pineArtifacts()

if (data.indicator_config && !this.selectedPinePath()) {
  this.restoreIndicator(data.indicator_config.pine, ...); // will re-evaluate + set again
}
```

If the backtest produced pre-computed `pine_artifacts.json` for the symbol
AND the user had saved an `indicator_config` for it, both sets are pushed:
first the backend artifacts, then the freshly evaluated ones. During the
brief window between the two calls the user sees backend artifacts, which
may differ from their selected indicator. Plus any `setPineArtifacts` clears
primitives before re-attaching, so there is a visual flicker.

---

### 2.5 Pine Script `display=display.none` parameter ignored

**File**: [packages/tools/src/pine2js/codegen-js.ts](packages/tools/src/pine2js/codegen-js.ts) / [pine-runtime.ts](pine-runtime.ts)

**Evidence**

`StructureEngine.pine` line 31: `plot(na, display=display.none)` is a
no-op in Pine (required just to legalize the indicator). The generated JS
is:

```js
rt.plot(null, /*display*/ 'none');
```

But `rt.plot(value, title, color, linewidth, style)` uses the 2nd positional
arg as `title`. So the plot gets the title `'none'` instead of being
discarded. This creates a phantom `plots.none` entry with all-`null` values,
which `ChartManager.addPlotSeries` filters to an empty dataset. Not a
crasher here, but it hides a generic problem:

**The codegen does not respect Pine keyword arguments whose positional
order differs from the runtime signature.** `display`, `show_last`,
`editable`, `trackprice`, `histbase`, `offset` are all silently dropped
onto whatever positional slot follows.

---

## 3. HIGH-severity bugs

### 3.1 `color.new` produces 8-digit hex that breaks several consumers

**File**: [pine-runtime.ts](pine-runtime.ts#L331)

```ts
new: (baseColor: string, transp: number = 0): string => {
  const a = Math.round((100 - transp) * 2.55);
  if (baseColor.startsWith('#')) {
    const rgb = baseColor.slice(0, 7);
    return `${rgb}${a.toString(16).padStart(2, '0')}`;
  }
  return `${baseColor}${a.toString(16).padStart(2, '0')}`;
}
```

Returns `#RRGGBBAA`. This is valid CSS Color 4, supported by modern
Canvas 2D, but:

- Some color inputs in `ChartManager` (e.g. `addLineSeries({ color })`,
  `createPriceLine({ color })` in `lightweight-charts`) only accept
  6-digit hex / named / `rgba()` — 8-digit may silently render as black
  or be ignored depending on library version.
- If `baseColor` is a named color (falls into the `else` branch), the
  function concatenates `"red" + "ff"` → `"redff"` which is invalid.
- Pine semantics specify `color.new(color, transp)` where `transp` is
  0..100 (0 = opaque). The runtime matches Pine, but downstream
  consumers assume `#RRGGBB`.

### 3.2 `lineStyle` / `labelStyle` constants are strings, not enum values

**File**: [pine-runtime.ts](pine-runtime.ts#L367)

```ts
export const line = {
  style_solid: 'solid',
  style_dashed: 'dashed',
  style_dotted: 'dotted',
  style_arrow_left: 'arrow_left',
  ...
};
```

`PineLineRenderer` recognizes `'solid' | 'dashed' | 'dotted'` only.
`'arrow_left'`, `'arrow_right'`, `'arrow_both'` fall through to `'solid'`
with no visible arrowhead. Label styles (`label_down`, `label_up`,
`label_left`, `label_right`, …) are not interpreted at all by
`PineLabelPrimitive` (see §3.5).

### 3.3 `plotshape` styles are stored but no primitive renders them

Runtime collects `plotShapes[name].entries[]` with shape (`triangleup`,
`triangledown`, `circle`, `cross`, `xcross`, `arrowup`, `arrowdown`, …),
location (`abovebar`, `belowbar`, `absolute`, `top`, `bottom`), color,
text. Even if §2.2 is fixed and data reaches the frontend, there is **no
primitive class** that knows how to draw shapes. `PineLabelPrimitive` only
handles labels (text + styled box), not triangle markers.

### 3.4 `ta.*` stateful functions leak across evaluations

**File**: [pine-runtime.ts](pine-runtime.ts) and global `ta` namespace

Many `ta.*` implementations keep state in the `PineRuntime._taChangeCounter`
and `rt.state` (per-indicator `_ta_change_N` keys). A fresh `PineRuntime` is
constructed for every `evaluate()` call, so leakage is limited. **However**,
the codegen emits `ta.sma(close, N)` / `ta.atr(N)` style calls that rely on
the full historical `close` array. When input values change, the entire
run is re-executed — which is correct but slow, and there is no
memoization. For 5-minute GOLD with 10 000 candles each input slider
movement re-runs the full loop.

### 3.5 `PineLabelPrimitive` draws a simple pill and ignores `style`

The label style constants (`label_up`, `label_down`, etc.) determine the
tail direction of the label in real TradingView. The primitive currently
draws a rounded rectangle on the label's `y` coordinate with no tail
positioning, so all labels look the same regardless of declared style.

### 3.6 Plot deduplication replaces legitimate distinct bars

**File**: [services/chart-manager.ts](cockpit/frontend/src/app/pages/logs/trade-viewer/services/chart-manager.ts) `deduplicatePlotData`.

`lightweight-charts` requires strictly ascending time. If two consecutive
candles share the same timestamp (DST, missing data), the plot dedup keeps
the last entry. For plots that change between duplicates (e.g. an MA that
stepped up), the first value is silently dropped without logging. Fine in
practice, worth noting for data integrity.

### 3.7 `pine_artifacts` from backend and frontend use different conventions

The backtest writes `pine_artifacts.json` on the server (bar-index-resolved,
ISO strings). The frontend evaluator re-runs the Pine on the candles it
received and produces its own artifacts. There is no schema validation
between them, and no way for the user to tell which set is currently
displayed. This reinforces the "stale artifacts" confusion of §2.3.a.

### 3.8 Pine input type `session` goes through `inputString`

`inputSession` delegates to `inputString`. The session validator in
[scripts/pines/pine/subindicators/](scripts/pines/pine/subindicators) does
not yet enforce the `HHMM-HHMM:1234567` format. Any user typo is passed
to `rt.timeFunc(session)` which is a stub returning `time.current`. All
session-filtered logic is silently disabled.

---

## 4. MEDIUM-severity bugs and UX gaps

### 4.1 No debounce on input changes

`onPineInputChange` calls `evaluateSelectedPine()` synchronously on every
keystroke. Typing `100` in "Bar Limit" triggers 3 full re-evaluations
(1, 10, 100). Combined with §3.4, this is wasteful and can make the UI
stutter.

### 4.2 Input editor uses `inp.var` as React-style key but `initPineFromJs` maps it from `key` which already contains `::`

The editor template iterates `@for (inp of group.inputs; track inp.var)`.
`inp.var = 'group::title'`. If two inputs in the same group share a title
(theoretically allowed), tracking collisions arise. Low risk, worth a
sanity check.

### 4.3 `restoreIndicator` races against `buildChart`

`loadSymbolData`:
```ts
this.buildChart(data.candles);
if (data.indicator_config && !this.selectedPinePath()) {
  this.restoreIndicator(...);
}
```

`restoreIndicator` calls `this.api.getPineJs(pine).subscribe(...)` which is
async. Between `buildChart` (which calls `setPineArtifacts` with the
backend ones) and the arrival of the JS compilation, `pineArtifacts()` and
the rendered primitives disagree. Trivial fix: hide primitives during
restore or show a "Restoring indicator…" overlay.

### 4.4 Pine input values saved per-symbol but the schema is undocumented

`scheduleSaveIndicator` serializes `{pine, inputs, artifacts}` to the
backend via `saveIndicatorConfig`. There is no migration strategy:
changing a Pine's input key (e.g. group name) orphans old saved configs.
Symptom: user adjusts inputs, switches symbol, switches back, inputs
revert to a previous state.

### 4.5 `pineVisible` toggle does not pause evaluation

Turning off "Pine" (eye icon) just calls `setPineArtifacts(null)`. The
runtime still evaluates on every input change and discards the result.

### 4.6 Trade markers and Pine plots share the same `addLineSeries` pool

`ChartManager.tradeLineSeries` and `plotSeries` both add line series to
the same chart. No naming convention exists. If a Pine declares a plot
titled `"Trade Line"`, it would collide visually with trade entry/exit
markers.

### 4.7 The frontend cannot reach a `Pine` whose `.js` failed to compile

Backend endpoint `/pines/js/:path` returns HTTP 500 with a JSON body on
parse errors. `api.getPineJs(path)` is typed as `responseType: 'text'`, so
the caller sees a stringified error JSON as "JS source", which then throws
inside `new Function(...)` at runtime. User experience: "Pine parse error:
SyntaxError" where the real issue was on the server side.

### 4.8 No unit test covers the pine2js → browser runtime round-trip

`packages/tools/src/pine2js/codegen-js.test.ts` tests codegen snapshots
but nothing validates that the emitted code runs against the actual
browser `pine-runtime.ts`. The switch-in-function defect (§2.1) would be
caught by the simplest "generate + execute" smoke test.

### 4.9 `pine-runtime.ts` lives at the repo root, not in `packages/`

The single file is ~1900 lines and imported via the alias `@pine-runtime`
from Angular. It is not versioned, not published, not typed into any
package. Any contract drift between `pine2js` (generates calls) and the
runtime (provides methods) is silent. Symptoms show up as
`rt.someFn is not a function` only when that method is exercised.

### 4.10 Silent `inputColor` type coercion

`inputColor` delegates to `inputString`. If the user picks a color with
`<input type="color">`, the value is `#rrggbb` (6 digits) — but the
indicator may have stored `color.new(...)` which at runtime is 8 digits.
Reset-to-default and restore-from-save may disagree.

### 4.11 `ngAfterRender` init races against `ActivatedRoute` params

`constructor() { afterNextRender(() => this.initFromRoute(); ...); }` is
fine, but `keydown`/`keyup` listeners are attached globally to
`document`. If the user opens two Trade Viewer instances (e.g. two
windows), each handler fires on both.

### 4.12 The `pineInputValues` shape is `Record<string, unknown>` without
validation. A malformed saved config cannot be detected.

### 4.13 `deduplicateRawCandles` runs **twice** on every load

`loadSymbolData` calls `this.chartManager.deduplicateRawCandles(data.candles)`
to feed `rawCandles`. Then `buildChart(data.candles)` calls
`setData(raw)` which again runs `deduplicateRawCandles(raw)`. The Pine
evaluator therefore sees a different candle set than the chart if the
original array had duplicates that were later mutated by other paths.

### 4.14 `display=display.none` passes a string `'none'` instead of being
stripped by codegen (see §2.5). Creates a phantom plot named `"none"`.

---

## 5. LOW-severity / architectural concerns

### 5.1 No feedback for expensive evaluations
No spinner, no progress bar, no "N bars evaluated" counter. Users cannot
distinguish "slow" from "broken".

### 5.2 No way to view the generated JS in-browser
For debugging, being able to inspect the compiled module (e.g. in a
devtools panel) would turn "COL_INIT is not defined" into a 10-second fix.

### 5.3 No Pine error line mapping
Even though codegen produces an inline source map, the evaluator does not
use it. Errors show the JS stack, not the `.pine` line.

### 5.4 `xloc.bar_index` vs `xloc.bar_time` confusion
`resolveTime` in [pine-evaluator.service.ts](cockpit/frontend/src/app/pages/logs/trade-viewer/services/pine-evaluator.service.ts) tries to guess. Mixed-mode Pines (label on bar_index, box on bar_time in the same indicator) can produce drawings that are offset by several bars.

### 5.5 `ChartManager` holds 4+ separate series lists (`candle`, `volume`, `plotSeries`, `tradeLineSeries`, primitives) and clears them via different paths. A single `clearAll()` → `rebuild()` pipeline would reduce bugs.

### 5.6 `setPineArtifacts` with `null` does not reset `pineArtifacts` signal
Toggling the Pine eye off hides primitives on the chart but the signal
still holds the last artifacts. If anything else reads from the signal
(export, screenshot metadata), it gets inconsistent output.

### 5.7 No way to pin an indicator as "default" across symbols
`indicator_config` is stored per symbol. If the user almost always wants
PivotEngine on every symbol, they must re-pick it every time they switch.

### 5.8 `PineStyle` type exists but is never populated
`buildSettings` returns `styles: []`. The `styles` panel in the editor is
dead code.

### 5.9 No TypeScript typing across boundary
`inputOverrides` and `pineInputValues()` are both
`Record<string, unknown>`. Changing a boolean input through the editor
stores `true`/`false`, but `inputBool` only matches on `typeof v ===
'boolean'`. A numeric 0/1 from e.g. `+event.target.value` would fall
through to `defval`.

### 5.10 The compiled JS files in `scripts/pines/js/` are not actually
used at runtime by Trade Viewer. The backend route `/pines/js/:path` runs
the compiler on every request. The pre-built files create confusion
("I edited the Pine but the .js shows the old code") without serving any
purpose.

---

## 6. Incomplete rendering (things the Pine declares but the UI omits)

Beyond bugs, the current ChartManager simply does not implement several
Pine visual primitives:

| Pine primitive | Currently rendered? | Notes |
|---|---|---|
| `box.new` | ✅ | OK |
| `line.new` | ✅ | solid/dashed/dotted only; no arrowheads |
| `label.new` | ⚠ Partial | text + pill; style (tail direction) ignored |
| `plot(series)` | ✅ | as line series |
| `plotshape` | ❌ | not forwarded from evaluator (§2.2) |
| `plotchar` | ❌ | same |
| `plotarrow` | ❌ | same |
| `plotcandle` | ❌ | not supported at all |
| `hline` | ⚠ | falls into generic `plot` path |
| `fill` (between plots) | ❌ | not supported |
| `bgcolor` | ❌ | not supported |
| `barcolor` | ❌ | not supported |
| `table.*` | ❌ | runtime has no-op stubs only |
| `alert` / `alertcondition` | ❌ | not relevant in viewer, but silently discarded |

---

## 7. Reproduction / verification checklist

These are the minimal flows that must be green after fixes.

1. **StructureEngine loads without error**
   - Select StructureEngine from Pine dropdown.
   - Expect: no red banner; zigzag links/labels visible.

2. **PivotEngine raw pivots render**
   - Select PivotEngine, toggle "Show Raw Pivots" ON.
   - Expect: yellow triangles at each pivot on the chart.

3. **Input change propagates**
   - In BoxEngine, change "Swing Lookback" 1 → 5.
   - Expect: boxes re-compute within ~500 ms; spinner visible during compute;
     no stale boxes from previous value remain.

4. **Switching indicators clears previous artifacts**
   - Load BoxEngine, then switch to StructureEngine.
   - Expect: BoxEngine boxes disappear immediately when the new indicator
     starts evaluating, regardless of evaluation success.

5. **Failed evaluation shows the real Pine line**
   - Introduce a Pine error deliberately.
   - Expect: error banner references `.pine` source line, not JS stack.

6. **No stale state after "None" selection**
   - Select an indicator, then "— Pine —" (None).
   - Expect: primitives removed, saved config deleted, evaluation stopped.

---

## 8. Proposed architecture (to be used when implementing fixes)

This section is not code — it's the target design that addresses every
class of bug above.

### 8.1 Single source of truth: a `PineSession` service

One Angular injectable owns:
- currently selected pine path
- cached compiled JS per path
- current input values
- current `PineArtifacts`
- current `evaluationStatus: 'idle' | 'compiling' | 'evaluating' | 'error'`
- last error with Pine-source line mapping

Trade Viewer subscribes to signals on this service; `ChartManager` is a
pure consumer (artifacts in → primitives out). The component no longer
orchestrates the compile/evaluate flow.

### 8.2 Explicit evaluation states

`evaluationStatus` drives the UI:
- `'compiling'` → "Compiling Pine…" spinner.
- `'evaluating'` → "Evaluating on N bars…" with progress.
- `'error'` → red banner with Pine line + "Retry" button, primitives
  cleared.
- `'idle'` → last success displayed.

### 8.3 Input changes are debounced and cancellable

Each input change schedules a new evaluation with a 150 ms debounce. If a
new change arrives before the previous finishes, the previous is
cancelled (via `AbortController` passed through to the runtime). For very
long series, evaluation runs inside a Web Worker so the UI stays
responsive.

### 8.4 Full artifact pipeline

Extend `PineArtifacts` to include `plotShapes`, `bgcolor`, `barcolor`,
`fills`. Each gets a dedicated primitive class. `ChartManager` exposes a
single `setArtifacts(artifacts)` that replaces everything atomically.

### 8.5 Fix the codegen defect class, not just the symptom

`collectIdents` must recurse into any nested array structure. Add a unit
test that runs StructureEngine end-to-end through the same runtime the
browser uses, so contract drift is caught at compile time.

### 8.6 Pine source map surface

Decode the source map inline with the emitted JS. Wrap user-code calls
with a try/catch that reports Pine-source line + column on failure.

### 8.7 Backend / frontend artifact reconciliation

Either:
(a) Always trust backend-precomputed artifacts for read-only logs; disable
the Pine selector unless the user opts in.
(b) Always ignore the backend's `pine_artifacts.json` in Trade Viewer and
re-evaluate client-side — one source of truth.

(b) is simpler and matches the user's expectation ("pick indicator → see
it now").

---

## 9. Suggested fix order

1. **Fix `collectIdents` switch-case recursion** (§2.1) — unblocks
   StructureEngine and any future switch-based Pine.
2. **Forward `plotShapes` through the evaluator** and add a
   `PineShapePrimitive` (§2.2, §3.3) — unblocks PivotEngine raw pivots.
3. **Clear artifacts on evaluation failure** (§2.3.a) — removes the
   "stale BoxEngine" confusion.
4. **Add an `evaluationStatus` signal + spinner** (§2.3.b, §5.1).
5. **Debounce input changes** (§4.1).
6. **Strip `display=display.none` plots in codegen** (§2.5, §4.14).
7. **Map Pine keyword arguments to named params in the codegen** (§2.5 root
   cause).
8. **Fix `color.new` fallback for named colors** (§3.1).
9. **Centralise Pine state in a `PineSession` service** (§8.1) — makes
   every remaining fix easier.
10. Progressive: `label` style tails (§3.5), `bgcolor`/`barcolor`
    (§6), source-map-based error lines (§5.3), Web Worker evaluation
    (§8.3).

---

## 10. Out of scope for this diagnosis

- Drawing tools (box/line/trendline/metric) — those are independent of
  Pine and mostly work.
- Trade markers and price lines — independent system; reviewed only to
  confirm they don't interfere.
- Strategy execution inside the runtime — Pine "strategy" indicators are
  not exposed in Trade Viewer today.
