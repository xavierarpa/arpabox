import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parse as parseToml } from 'smol-toml';
const SHARED_CONFIG_FILE = 'arpabox.toml';
const LOCAL_CONFIG_FILE = 'arpabox.local.toml';
function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}
function mergeConfig(base, override) {
    const merged = { ...base };
    for (const [key, value] of Object.entries(override)) {
        const current = merged[key];
        merged[key] = isPlainObject(current) && isPlainObject(value)
            ? mergeConfig(current, value)
            : value;
    }
    return merged;
}
function readTomlFile(path) {
    if (!existsSync(path))
        return {};
    return parseToml(readFileSync(path, 'utf-8'));
}
function hasWorkspaceConfig(root) {
    return existsSync(resolve(root, SHARED_CONFIG_FILE)) || existsSync(resolve(root, LOCAL_CONFIG_FILE));
}
export function findWorkspaceRoot(startDir) {
    let current = startDir;
    for (let i = 0; i < 15; i++) {
        if (hasWorkspaceConfig(current))
            return current;
        const parent = dirname(current);
        if (parent === current)
            break;
        current = parent;
    }
    return startDir;
}
export function loadWorkspaceConfig(root) {
    const shared = readTomlFile(resolve(root, SHARED_CONFIG_FILE));
    const local = readTomlFile(resolve(root, LOCAL_CONFIG_FILE));
    return mergeConfig(shared, local);
}
//# sourceMappingURL=config-files.js.map