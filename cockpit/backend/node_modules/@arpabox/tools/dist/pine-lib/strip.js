/** Strip — removes comments, blank lines, and trailing whitespace from Pine Script.
 *
 * Modes:
 *   comments — remove // comments (keeps //@annotations)
 *   blanks   — collapse consecutive blank lines
 *   full     — comments + blanks + trailing whitespace (default)
 */
const RE_ANNOTATION = /^\s*\/\/\s*@/;
function findCommentStart(line) {
    let i = 0;
    const n = line.length;
    while (i < n - 1) {
        const ch = line[i];
        if (ch === "'" || ch === '"') {
            const quote = ch;
            i++;
            while (i < n) {
                if (line[i] === '\\' && i + 1 < n) {
                    i += 2;
                    continue;
                }
                if (line[i] === quote)
                    break;
                i++;
            }
            i++;
            continue;
        }
        if (ch === '/' && line[i + 1] === '/')
            return i;
        i++;
    }
    return -1;
}
function stripLineComment(line) {
    const stripped = line.trimStart();
    if (RE_ANNOTATION.test(line))
        return line;
    if (stripped.startsWith('//'))
        return '';
    const pos = findCommentStart(line);
    if (pos >= 0)
        return line.slice(0, pos);
    return line;
}
export function stripComments(source) {
    return source.split('\n').map(stripLineComment).join('\n');
}
export function stripBlanks(source) {
    return source.replace(/\n{3,}/g, '\n\n');
}
export function stripTrailing(source) {
    return source.split('\n').map(l => l.trimEnd()).join('\n');
}
export function stripPine(source, mode = 'full') {
    if (mode === 'comments' || mode === 'full')
        source = stripComments(source);
    if (mode === 'blanks' || mode === 'full')
        source = stripBlanks(source);
    if (mode === 'full')
        source = stripTrailing(source);
    return source.replace(/^\n+|\n+$/g, '') + '\n';
}
