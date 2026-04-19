/** Accounts API — manage platform account configurations. */
import { Hono } from 'hono';
declare const accounts: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default accounts;
