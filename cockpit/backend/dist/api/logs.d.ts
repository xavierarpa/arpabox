/** Logs API — browse backtest runs, trades, candles, indicator configs. */
import { Hono } from 'hono';
declare const logs: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default logs;
