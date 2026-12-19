import type { Mt5Account } from './types.js';
export declare function generateIniFile(account: Mt5Account, outputDir: string): Promise<string>;
export declare function generateSetFile(port: number, authToken: string, timerMs: number, outputDir: string): Promise<string>;
