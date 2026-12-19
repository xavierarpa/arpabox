/**
 * Local mirror of the pine-runtime types we need from inside the cockpit
 * backend. The actual `pine-runtime.ts` lives at the repo root and is
 * imported dynamically (`import(pathToFileURL(...))`) at runtime, but
 * `cockpit/backend/tsconfig.json` pins `rootDir` to `src` so we cannot
 * `import type` across the boundary at compile time.
 *
 * Keep this file in sync with the public surface used by `runner.ts`,
 * `strategy-loader.ts`, and `aggregator.ts` only. It is **not** exhaustive.
 */
export {};
