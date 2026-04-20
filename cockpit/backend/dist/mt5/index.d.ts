export { TerminalManager } from './terminal-manager.js';
export { checkHealth, bridgeCall } from './terminal-health.js';
export { generateIniFile, generateSetFile } from './terminal-config.js';
export { getTerminalManager, shutdownTerminalManager } from './manager-singleton.js';
<<<<<<< Updated upstream
export { autoRegisterMt5Accounts } from './auto-register.js';
=======
export { autoRegisterMt5Accounts, autoConnectMt5AccountsOnStartup } from './auto-register.js';
>>>>>>> Stashed changes
export { autoConnect } from './auto-connect.js';
export type * from './types.js';
