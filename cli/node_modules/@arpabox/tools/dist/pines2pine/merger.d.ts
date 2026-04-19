/** pines2pine merger — merges multiple .pine SubIndicators into one .pine file.
 *
 * Port of merger.py. Uses the pine-lib lexer/parser for AST analysis.
 */
export interface EngineConfig {
    name: string;
    file: string;
    prefix: string;
    renames: Record<string, string>;
}
export type DeclarationType = 'indicator' | 'strategy' | 'library';
export interface Manifest {
    output: string;
    engines: EngineConfig[];
    sharedConstants: string[];
    sharedFunctions: string[];
    declarationType: DeclarationType;
    indicatorName: string;
    shorttitle: string;
    maxBoxesCount: number;
    maxLabelsCount: number;
    maxLinesCount: number;
    extraTail: string;
}
export declare function loadManifest(path: string): Manifest;
export interface PineDirectives {
    prefix: string | null;
    renames: Record<string, string>;
    shared: string[];
}
export declare function parseDirectives(source: string): PineDirectives;
export declare function extractSymbols(source: string): Record<string, string[]>;
/** Detect if source uses indicator(), strategy(), or library(). */
export declare function detectDeclarationType(source: string): DeclarationType;
export declare function findBodyStart(source: string): number;
export declare function buildManifestFromFiles(pineFiles: string[], baseDir?: string, output?: string, indicatorName?: string, shorttitle?: string): Manifest;
export declare function manifestToDict(manifest: Manifest): Record<string, unknown>;
export declare function mergeEngines(manifest: Manifest, baseDir?: string): string;
