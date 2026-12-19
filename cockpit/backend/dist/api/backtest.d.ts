/** Backtest API — config defaults, symbols, scripts, and execution. */
import { Hono } from 'hono';
declare const backtest: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default backtest;
