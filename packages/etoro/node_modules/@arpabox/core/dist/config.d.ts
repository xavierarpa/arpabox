/**
 * Shared configuration schemas and loader helpers.
 *
 * Platform-specific modules define their own Keys and `loadConfig()`,
 * but reuse these common parameter schemas.
 */
import { z } from 'zod';
export declare const StrategyParamsSchema: z.ZodObject<{
    fib_levels: z.ZodDefault<z.ZodArray<z.ZodNumber, "many">>;
    risk_pct: z.ZodDefault<z.ZodNumber>;
    max_trades_per_day: z.ZodDefault<z.ZodNumber>;
    zone_tolerance_pct: z.ZodDefault<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    fib_levels: number[];
    risk_pct: number;
    max_trades_per_day: number;
    zone_tolerance_pct: number;
}, {
    fib_levels?: number[] | undefined;
    risk_pct?: number | undefined;
    max_trades_per_day?: number | undefined;
    zone_tolerance_pct?: number | undefined;
}>;
export declare const SessionParamsSchema: z.ZodObject<{
    london_start: z.ZodDefault<z.ZodString>;
    london_end: z.ZodDefault<z.ZodString>;
    newyork_start: z.ZodDefault<z.ZodString>;
    newyork_end: z.ZodDefault<z.ZodString>;
    timezone: z.ZodDefault<z.ZodString>;
    session_mode: z.ZodDefault<z.ZodEnum<["strict", "extended", "always"]>>;
}, "strip", z.ZodTypeAny, {
    london_start: string;
    london_end: string;
    newyork_start: string;
    newyork_end: string;
    timezone: string;
    session_mode: "strict" | "extended" | "always";
}, {
    london_start?: string | undefined;
    london_end?: string | undefined;
    newyork_start?: string | undefined;
    newyork_end?: string | undefined;
    timezone?: string | undefined;
    session_mode?: "strict" | "extended" | "always" | undefined;
}>;
export declare const AgentParamsSchema: z.ZodObject<{
    cycle_interval_seconds: z.ZodDefault<z.ZodNumber>;
    environment: z.ZodDefault<z.ZodString>;
    daily_loss_limit_pct: z.ZodDefault<z.ZodNumber>;
    pause_hours_on_limit: z.ZodDefault<z.ZodNumber>;
    llm_base_url: z.ZodDefault<z.ZodString>;
    llm_model: z.ZodDefault<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    cycle_interval_seconds: number;
    environment: string;
    daily_loss_limit_pct: number;
    pause_hours_on_limit: number;
    llm_base_url: string;
    llm_model: string;
}, {
    cycle_interval_seconds?: number | undefined;
    environment?: string | undefined;
    daily_loss_limit_pct?: number | undefined;
    pause_hours_on_limit?: number | undefined;
    llm_base_url?: string | undefined;
    llm_model?: string | undefined;
}>;
export declare const BacktestParamsSchema: z.ZodObject<{
    initial_capital: z.ZodDefault<z.ZodNumber>;
    monte_carlo_iterations: z.ZodDefault<z.ZodNumber>;
    walk_forward_train_pct: z.ZodDefault<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    initial_capital: number;
    monte_carlo_iterations: number;
    walk_forward_train_pct: number;
}, {
    initial_capital?: number | undefined;
    monte_carlo_iterations?: number | undefined;
    walk_forward_train_pct?: number | undefined;
}>;
export type StrategyParams = z.infer<typeof StrategyParamsSchema>;
export type SessionParams = z.infer<typeof SessionParamsSchema>;
export type AgentParams = z.infer<typeof AgentParamsSchema>;
export type BacktestParams = z.infer<typeof BacktestParamsSchema>;
export interface LoadedParams {
    strategy: StrategyParams;
    sessions: SessionParams;
    agent: AgentParams;
    backtest: BacktestParams;
    instruments: Record<string, unknown>[];
    extras: Record<string, unknown>;
}
/**
 * Load parameters.json + instruments.json from `root/config/`.
 *
 * Core defaults are applied first, then platform-specific overrides on top.
 */
export declare function loadParamsAndInstruments(root: string, defaultsPath?: string): LoadedParams;
//# sourceMappingURL=config.d.ts.map