export declare const SHARED_CONFIG_FILE = "arpabox.toml";
export declare const LOCAL_CONFIG_FILE = "arpabox.local.toml";
export declare const CREDENTIALS_CONFIG_FILE = "arpabox.credentials.toml";
export declare const CONFIG_BACKUP_DIR = ".config-backups";
export declare function hasWorkspaceConfig(root: string): boolean;
export declare function findWorkspaceRoot(startDir: string): string;
export declare function sharedConfigPath(root: string): string;
export declare function localConfigPath(root: string): string;
export declare function credentialsConfigPath(root: string): string;
export declare function configBackupDir(root: string): string;
export declare function loadMergedWorkspaceConfig(root: string): Record<string, unknown>;
export declare function readEditableConfigText(root: string): {
    path: string;
    content: string;
};
