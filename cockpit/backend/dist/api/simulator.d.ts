/** Simulator API — candle fetch + in-process strategy execution for the
 * unified `/run` flow.
 *
 *   GET  /simulator/config       form defaults (mirrors /backtest/config)
 *   POST /simulator/run          Manual mode: fetch OHLCV (Yahoo or eToro), no strategy
 *                                Bot mode: fetch OHLCV + run Pine strategy in-process
 *   POST /simulator/save-report  persist a report
 *
 * See docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md.
 */
import { Hono } from 'hono';
declare const simulator: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default simulator;
