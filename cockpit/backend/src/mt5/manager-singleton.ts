// Shared TerminalManager singleton — lazy-initialized on first use.

import { resolve } from 'node:path';
import { getSettings } from '../config.js';
import { TerminalManager } from './terminal-manager.js';

let _manager: TerminalManager | null = null;

export function getTerminalManager(): TerminalManager {
  if (!_manager) {
    const portablesRoot = resolve(getSettings().workspaceRoot, '.mt5-portables');
    _manager = new TerminalManager(portablesRoot);
    _manager.startHealthMonitor();
  }
  return _manager;
}

export async function shutdownTerminalManager(): Promise<void> {
  if (_manager) {
    await _manager.shutdown();
    _manager = null;
  }
}
