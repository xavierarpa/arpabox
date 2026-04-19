/** Tools API — whitelisted tool execution and MT5 deploy. */
import { Hono } from 'hono';
declare const tools: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default tools;
