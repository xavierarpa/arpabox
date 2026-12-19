/** Pines API — list Pine files, inputs, JS compilation. */
import { Hono } from 'hono';
declare const pines: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
/** Build PINE_SETTINGS from source — { indicator, inputs[], styles[] }. */
export declare function buildSettings(source: string): Record<string, unknown>;
export default pines;
