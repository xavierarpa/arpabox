export { TerminalManager } from './terminal-manager.js';
export { checkHealth, bridgeCall, bridgePost } from './terminal-health.js';
export { generateIniFile, generateSetFile } from './terminal-config.js';
export { getTerminalManager, shutdownTerminalManager } from './manager-singleton.js';
export { autoRegisterMt5Accounts, autoConnectMt5AccountsOnStartup } from './auto-register.js';
export { autoConnect } from './auto-connect.js';
export type * from './types.js';
