# Pine Evaluation in Trade Viewer — Analysis & Plan

## Current State

### What Works: Default Pine (Pre-Computed)

The default pine indicator on Trade Viewer **works perfectly** because it uses **pre-computed static JSON**:

```
Backtest CLI (Python)
  → imports scripts/pines/py/ArpaBox_Indicator.py
  → runs PineEngine with candles
  → saves pine_artifacts.json + pine_settings.json to logs/{run_id}/{symbol}/

Trade Viewer (Frontend)
  → GET /api/logs/{platform}/{runId}/{symbol}/trade-viewer-data
  → receives { candles, trades, pine_artifacts, pine_settings }
  → chartManager.setPineArtifacts(data.pine_artifacts)
```

**No runtime evaluation.** Just reads JSON.

---

### What Fails: Custom Pine Selection (Browser JS Evaluation)

The current pipeline for user-selected pine indicators:

```
.pine → pine2ts → .ts → esbuild (on-demand in backend) → .js → HTTP → browser → new Function() → PineRuntime.run()
```

**Multiple failure points identified:**

#### 1. 404 Routing Bug (Starlette `{path:path}` Greedy Match)

The backend has two routes:
- `GET /pines/js/{pine_path:path}` — serve compiled JS
- `GET /pines/{pine_path:path}` — pine detail

Starlette's `{path:path}` is greedy. Despite reordering routes and restructuring the URL (`/pines/js/...`), the routing may still fail depending on Starlette version behavior. The current 404 at `http://localhost:4200/api/pines/js/ArpaBox_Indicator.pine` suggests this is **still not resolved** (or backend wasn't restarted).

**Diagnosis needed:** Test backend directly with `curl http://localhost:8000/api/pines/js/ArpaBox_Indicator.pine` to confirm.

#### 2. pine-runtime.ts Version Mismatch (CRITICAL)

Three copies exist:

| File | Size | Hash (SHA-256) |
|------|------|------|
| `scripts/tools/pine2ts/runtime.ts` | 70 KB | `08F844...` |
| `scripts/pines/ts/pine-runtime.ts` | 70 KB | `08F844...` (same) |
| `pine-runtime.ts` (repo root) | 59 KB | `004D7B...` (DIFFERENT) |

- The `.ts` pines import from `./pine-runtime` (the 70KB version in `scripts/pines/ts/`)
- esbuild compiles with `--external:./pine-runtime` → the runtime is NOT bundled into `.js`
- The compiled `.js` does `require("./pine-runtime")` at runtime
- The frontend intercepts this `require()` via `new Function()` and injects the **root** `pine-runtime.ts` (59KB version)
- The Angular tsconfig alias `@pine-runtime` points to the root 59KB version

**Result:** The compiled JS expects APIs from the 70KB runtime, but the frontend provides the 59KB runtime. Functions/types may be missing → **runtime errors after 404 is fixed.**

#### 3. On-Demand esbuild in Backend (Fragile)

The backend runs `npx esbuild` as a subprocess:
```python
subprocess.run(["npx", "esbuild", str(ts_path), "--bundle", ...])
```

Problems:
- Requires `esbuild` + `npx` in the backend's PATH
- Subprocess execution on Windows can be flaky
- 30-second timeout is generous but still a constraint
- Backend is a Python FastAPI server — running Node.js tooling from it is an anti-pattern
- No error visibility (stderr captured but only surfaced as HTTP 500)

#### 4. CJS Fake-Require in Browser (Fragile)

The `PineEvaluatorService.parseModule()` does:
```typescript
const fn = new Function('require', 'module', 'exports', jsText);
const fakeRequire = (path: string) => {
  if (path === './pine-runtime') return PineRuntimeModule;
  throw new Error(`Unknown require: ${path}`);
};
fn(fakeRequire, module, module.exports);
```

This is inherently fragile — depends on exact CJS output format from esbuild.

#### 5. Strategy Shown in Dropdown

Filter is `p.variants['ts']` but doesn't filter by `p.kind`. Both `ArpaBox_Indicator` and `ArpaBox_Strategy` have `.ts` variants → **both appear**. Strategies should not be selectable (they produce trades/equity, not just visual artifacts).

---

## Why .ts → .js? Why Not Use .ts Directly?

**Browsers cannot execute TypeScript.** The `.ts` files use:
```typescript
import { PineRuntime, ta, color, ... } from './pine-runtime';
```

These `import` statements need a bundler/compiler. Options:
1. **esbuild** (current) — compiles `.ts` → `.js` with CJS format
2. **Angular build** — would need the `.ts` to be part of the Angular project
3. **Backend evaluation** — skip browser entirely, evaluate in Python

The `.ts` intermediate is needed because `pine2ts` generates TypeScript (type-safe, testable). But **the browser needs JavaScript**.

---

## Why .py Works and .ts/.js Doesn't

| Aspect | .py Path | .ts/.js Path |
|--------|----------|--------------|
| **Transpiler** | `pine2py` (mature, tested) | `pine2ts` (same maturity) |
| **Runtime** | `pine2py/runtime.py` (single source) | 3 copies of `pine-runtime.ts` (diverged!) |
| **Execution** | Python backend, native | Browser via `new Function()` + fake require |
| **Compilation** | None needed (Python is interpreted) | esbuild subprocess (cross-platform issues) |
| **Integration** | Backtest CLI imports `.py` directly | Frontend must fetch `.js` via HTTP, parse CJS |
| **When it runs** | Once during backtest, results saved | On every pine selection + input change |

**Core insight:** The `.py` path succeeds because it's simple — Python imports Python. The `.ts/.js` path fails because it crosses three ecosystems (Python backend → Node.js esbuild → Browser CJS parsing).

---

## Options

### Option A: Backend Evaluation via .py (Recommended)

**Reuse the working .py pipeline.** Add a backend endpoint that evaluates any pine with custom inputs:

```
POST /api/pines/{path}/evaluate
Body: { candles: RawCandle[], inputs: Record<string, any> }
Response: PineArtifacts
```

Backend flow:
```
Receives candles + input overrides
  → imports scripts/pines/py/{stem}.py
  → creates PineEngine with overridden inputs
  → runs all candles through pineMain()
  → returns { boxes, lines, labels, plots }
```

**Pros:**
- `.py` already works — proven, tested
- No esbuild dependency
- No CJS parsing in browser
- No pine-runtime version mismatch
- Single runtime source of truth (`pine2py/runtime.py`)
- Backend controls evaluation — easier to debug

**Cons:**
- Round-trip per input change (~50-200ms on localhost — acceptable)
- Need to handle candle data transfer (POST body can be large)
- `.py` variant must exist for every pine (currently true for main indicators)

**Effort:** Small — new endpoint + call from frontend. Remove esbuild/evaluator code.

---

### Option B: Pre-Compile via `pine2js` Tool (Keep Browser Eval)

Create a `scripts/tools/pine2js/` tool (like `pine2py`, `pine2ts`) that:
```
.ts + pine-runtime.ts → esbuild bundle → .js (self-contained)
```

- Run as a build step: `python -m pine2js compile ArpaBox_Indicator.ts`
- Outputs to `scripts/pines/js/`
- Backend just serves static `.js` files (no subprocess)
- Frontend still evaluates in browser

**Key fix:** Bundle `pine-runtime` INTO the `.js` (remove `--external`), so there's no runtime mismatch. The `new Function()` evaluator becomes simpler — no fake `require()` needed.

**Pros:**
- Fast browser-side evaluation (no round-trips)
- No esbuild in backend — just static file serving
- Eliminates runtime version mismatch (bundled into `.js`)
- Clean tool pipeline: `pine2ts` → `pine2js`

**Cons:**
- New tool to build/maintain
- `.js` files are large (~80KB bundled) — but cached after first load
- Must re-run tool after any `.pine` change
- Still uses `new Function()` (but simpler without fake require)

**Effort:** Medium — new tool + simplify evaluator + remove backend compilation.

---

### Option C: Fix Current Pipeline (Not Recommended)

Fix the routing, sync the runtimes, hope esbuild works on all platforms.

**Why not:**
- Already failed 3 times with routing fixes
- Runtime version mismatch is a design flaw (3 copies)
- esbuild subprocess from Python is an anti-pattern
- Fragile CJS parsing will break with esbuild version changes

---

## Recommendation

**Option A (backend .py evaluation)** for immediate reliability. Then **Option B (pine2js tool)** later for instant input feedback if latency matters.

### Implementation Plan for Option A

1. **New endpoint** `POST /api/pines/{path}/evaluate`
   - Accepts `{ candles, inputs }` in body
   - Dynamically imports `scripts/pines/py/{stem}.py`
   - Creates runtime with overridden inputs
   - Runs evaluation, returns PineArtifacts JSON

2. **Frontend changes**
   - Replace `PineEvaluatorService` browser eval → API call to `/evaluate`
   - On pine select: send candles + default inputs → get artifacts
   - On input change: send candles + updated inputs → get artifacts (debounced ~300ms)
   - Remove: esbuild compilation, `getPineJs()`, CJS parsing, `@pine-runtime` alias

3. **Filter dropdown**
   - Filter by `p.kind === 'indicator'` (exclude strategies)
   - Filter by `p.variants['py']` (only pines with .py variant)

4. **Cleanup**
   - Remove `GET /pines/js/{path}` endpoint
   - Remove `_compile_ts_to_js()` function
   - Remove `pine-evaluator.service.ts` (or gut it to just call API)
   - Remove `@pine-runtime` tsconfig alias
   - Remove `pine-runtime.ts` include from `tsconfig.app.json`

### Implementation Plan for Option B (Future)

1. Create `scripts/tools/pine2js/` tool
   - CLI: `python -m pine2js compile <file.ts> [-o output.js]`
   - Uses esbuild programmatically (or subprocess — but as explicit tool, not backend)
   - Bundles pine-runtime INTO the output (no `--external`)
   - Outputs self-contained `.js` with `pineMain` + `PINE_SETTINGS` as globals

2. Simplify `PineEvaluatorService`
   - No fake `require()` needed — everything is bundled
   - `new Function('PineRuntime', jsText)` with runtime passed as argument
   - Or: output as ES module and use dynamic `import()`

3. Integrate into transpiler pipeline
   - `pine2ts convert X.pine` → outputs `.ts`
   - `pine2js compile X.ts` → outputs `.js`
   - Or: combined `pine2ts convert X.pine --js` that does both steps

---

## Open Questions

1. **Performance:** Is ~100-300ms round-trip per input change acceptable? Or do we need instant client-side evaluation?
2. **pine-runtime.ts divergence:** Root (59KB) vs pine2ts/runtime.ts (70KB) — which is canonical? They need to be synced regardless of which option we choose.
3. **Subindicators:** `subindicators/BoxEngine.pine` has no `.ts` or `.py` variant. Should it? These are library files included by the main indicator.
4. **Strategy evaluation:** Should strategies ever be evaluable in Trade Viewer? If yes, what UI shows trades/equity?
