/** Simulator API — in-process strategy execution via @arpabox/core. */
import { Hono } from 'hono';
declare const simulator: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default simulator;
