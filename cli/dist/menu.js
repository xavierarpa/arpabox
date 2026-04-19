/** Main interactive menu loop. */
import { select } from '@inquirer/prompts';
import { banner } from './ui.js';
import { runBacktest } from './commands/backtest.js';
import { runOperate } from './commands/operate.js';
import { runCockpit } from './commands/cockpit.js';
import { runLogsMenu } from './commands/logs.js';
import { runToolsMenu } from './commands/tools.js';
export async function mainMenu(cfg) {
    banner();
    while (true) {
        const action = await select({
            message: 'What do you want to do?',
            choices: [
                { value: 'backtest', name: 'Backtest    — run historical simulation' },
                { value: 'operate', name: 'Operate     — live/demo trading bot' },
                { value: 'cockpit', name: 'Cockpit     — launch web dashboard' },
                { value: 'logs', name: 'Logs        — view trade logs' },
                { value: 'tools', name: 'Tools       — Pine transpiler, deploy, clean' },
                { value: 'exit', name: 'Exit' },
            ],
        });
        if (action === 'exit')
            break;
        switch (action) {
            case 'backtest':
                await runBacktest(cfg);
                break;
            case 'operate':
                await runOperate(cfg);
                break;
            case 'cockpit':
                await runCockpit(cfg);
                break;
            case 'logs':
                await runLogsMenu(cfg);
                break;
            case 'tools':
                await runToolsMenu(cfg);
                break;
        }
    }
}
//# sourceMappingURL=menu.js.map