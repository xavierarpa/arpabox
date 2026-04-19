/** Strip — removes comments, blank lines, and trailing whitespace from Pine Script.
 *
 * Modes:
 *   comments — remove // comments (keeps //@annotations)
 *   blanks   — collapse consecutive blank lines
 *   full     — comments + blanks + trailing whitespace (default)
 */
export declare function stripComments(source: string): string;
export declare function stripBlanks(source: string): string;
export declare function stripTrailing(source: string): string;
export declare function stripPine(source: string, mode?: 'comments' | 'blanks' | 'full'): string;
