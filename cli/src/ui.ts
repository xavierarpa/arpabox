/** UI helpers: banner, tables, success/error/info. */

import chalk from 'chalk';

export function banner(): void {
  const line = chalk.cyan('─'.repeat(30));
  console.log(line);
  console.log(chalk.bold.cyan('  A R P A B O X'));
  console.log(line);
  console.log();
}

export function summaryTable(params: Record<string, string | number | boolean>, title = 'Summary'): void {
  console.log(chalk.dim(`── ${title} ──`));
  for (const [k, v] of Object.entries(params)) {
    console.log(`  ${chalk.bold(k.padEnd(16))} ${chalk.green(String(v))}`);
  }
  console.log();
}

export function success(msg: string): void {
  console.log(`${chalk.bold.green('✔')} ${msg}`);
}

export function error(msg: string): void {
  console.log(`${chalk.bold.red('✘')} ${msg}`);
}

export function info(msg: string): void {
  console.log(`${chalk.dim('→')} ${msg}`);
}
