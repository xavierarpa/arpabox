/** Operate flow — platform → mode → engines → session → launch bot. */
import { select, checkbox } from '@inquirer/prompts';
import { PLATFORMS, SESSIONS, ENGINES, resolvePath } from '../config.js';
import { info, error, success } from '../ui.js';
import { run } from '../spawn.js';
export async function runOperate(cfg) {
    // 1. Platform
    const platform = await select({
        message: 'Platform',
        choices: [
            { value: 'etoro', name: 'etoro' },
            { value: 'metatrader5', name: 'metatrader5  [coming soon]', disabled: true },
        ],
    });
    // 2. Mode
    const mode = await select({
        message: 'Mode',
        choices: [
            { value: 'demo', name: 'Bot demo' },
            { value: 'real', name: 'Bot real       [coming soon]', disabled: true },
            { value: 'analyze', name: 'Agent analyze  [coming soon]', disabled: true },
            { value: 'operate', name: 'Agent operate  [coming soon]', disabled: true },
        ],
    });
    if (mode !== 'demo') {
        info(`Mode '${mode}' coming soon.`);
        return;
    }
    // 3. Engines
    const engines = await checkbox({
        message: 'Engine(s)',
        choices: ENGINES.map(e => ({ value: e, name: `${e.charAt(0).toUpperCase() + e.slice(1)} Engine`, checked: true })),
    });
    if (engines.length === 0) {
        error('Select at least one engine.');
        return;
    }
    // 4. Session
    const session = await select({
        message: 'Session schedule',
        choices: SESSIONS.map(s => ({ value: s.value, name: s.label })),
        default: cfg.backtest.session,
    });
    // Execute
    const meta = PLATFORMS[platform];
    if (!meta) {
        error(`Unknown platform: ${platform}`);
        return;
    }
    const cwd = resolvePath(cfg, meta.cwd);
    const args = ['--import', 'tsx', '-e', `import('${resolvePath(cfg, 'packages/' + platform + '/dist/index.js')}')`, '--session', session];
    info(`cd ${cwd}`);
    info('Ctrl+C to stop bot and return to menu');
    console.log();
    const code = await run({ cmd: 'node', args, cwd });
    if (code === 0)
        success('Bot stopped.');
    else if (code !== 1)
        error(`Bot exited with code ${code}.`);
}
//# sourceMappingURL=operate.js.map