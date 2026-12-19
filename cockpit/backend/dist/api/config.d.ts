/** Configuration API — read merged config, write local overrides, env-check. */
import { Hono } from 'hono';
declare const config: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default config;
