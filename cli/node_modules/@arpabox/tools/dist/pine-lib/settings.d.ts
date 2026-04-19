/** Settings — extracts input and style metadata from a Pine Script AST.
 *
 * Generates a JSON companion (_settings.json) with:
 * { indicator, inputs, styles }
 */
import type { Program } from './ast.js';
export interface SettingsResult {
    indicator: string;
    inputs: InputEntry[];
    styles: StyleEntry[];
}
export interface InputEntry {
    key: string;
    var: string;
    group: string;
    title: string;
    type: string;
    value: unknown;
    default: unknown;
    min?: number;
    max?: number;
    step?: number;
    options?: unknown[];
    tooltip?: string;
}
export interface StyleEntry {
    key: string;
    name: string;
    type: 'color' | 'string';
    value: string;
    default: string;
}
export declare function extractSettings(prog: Program): SettingsResult;
