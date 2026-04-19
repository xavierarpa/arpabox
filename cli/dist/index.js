#!/usr/bin/env node
/** ArpaBox CLI — interactive trading wizard. */
import { Command } from 'commander';
import { loadConfig } from './config.js';
import { mainMenu } from './menu.js';
import { runBacktest } from './commands/backtest.js';
const program = new Command();
program
    .name('arpabox')
    .description('ArpaBox CLI — interactive trading wizard')
    .version('0.1.0');
program
    .command('backtest')
    .description('Launch backtest directly')
    .option('--quick', 'Use arpabox.toml defaults without prompting')
    .option('--source <source>', 'Data source: etoro, yahoo, mt5')
    .option('--symbols <symbols>', 'Symbol(s) separated by comma')
    .option('--range-period <period>', 'Range by period: 1d, 1mo, 1y, etc.')
    .option('--from-date <date>', 'Start date YYYY-MM-DD')
    .option('--to-date <date>', 'End date YYYY-MM-DD')
    .action(async (opts) => {
    const cfg = loadConfig();
    const overrides = {};
    if (opts.source)
        overrides.source = opts.source;
    if (opts.symbols)
        overrides.symbols = opts.symbols.split(',').map((s) => s.trim());
    if (opts.rangePeriod) {
        overrides.range_mode = 'period';
        overrides.range_period = opts.rangePeriod;
    }
    if (opts.fromDate) {
        overrides.range_mode = 'dates';
        overrides.range_start = opts.fromDate;
    }
    if (opts.toDate)
        overrides.range_end = opts.toDate;
    await runBacktest(cfg, { quick: opts.quick, overrides: Object.keys(overrides).length ? overrides : undefined });
});
// Default: interactive wizard
program.action(async () => {
    const cfg = loadConfig();
    await mainMenu(cfg);
});
program.parseAsync();
//# sourceMappingURL=index.js.map