/** Accounts API — manage platform account configurations (ID-based, multi-account). */
import { Hono } from 'hono';
declare const accounts: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default accounts;
