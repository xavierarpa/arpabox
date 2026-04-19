export interface AccountCredentialField {
  key: string;
  label: string;
  type: 'text' | 'password' | 'number';
  required: boolean;
  placeholder?: string;
}

export interface PlatformDef {
  id: string;
  name: string;
  icon: string;
  accent: string;
  environments: string[];
  fields: AccountCredentialField[];
}

/** Stored account entry — has an ID and belongs to a platform. */
export interface AccountEntry {
  id: string;
  platform: string;
  label: string;
  environment: string;
  enabled: boolean;
  credentials: Record<string, string>;
}

export interface AccountTestResult {
  ok: boolean;
  detail: string;
}

export const PLATFORM_DEFS: PlatformDef[] = [
  {
    id: 'etoro',
    name: 'eToro',
    icon: 'account_balance',
    accent: '#26a69a',
    environments: [],
    fields: [
      { key: 'apiKey', label: 'Public API Key', type: 'password', required: true, placeholder: 'x-api-key' },
      { key: 'userKey', label: 'User Key', type: 'password', required: true, placeholder: 'x-user-key (environment tied to key)' },
    ],
  },
  {
    id: 'mt5',
    name: 'MetaTrader 5',
    icon: 'show_chart',
    accent: '#7c4dff',
    environments: ['demo', 'real'],
    fields: [
      { key: 'login', label: 'Login ID', type: 'number', required: true, placeholder: '12345678' },
      { key: 'password', label: 'Password', type: 'password', required: true, placeholder: 'MT5 password' },
      { key: 'server', label: 'Server', type: 'text', required: true, placeholder: 'MetaQuotes-Demo' },
    ],
  },
];

export function getPlatformDef(platformId: string): PlatformDef | undefined {
  return PLATFORM_DEFS.find(p => p.id === platformId);
}
