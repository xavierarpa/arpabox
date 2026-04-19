/** Dashboard API — aggregated summary from latest backtests. */
import { Hono } from 'hono';
declare const dashboard: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default dashboard;
