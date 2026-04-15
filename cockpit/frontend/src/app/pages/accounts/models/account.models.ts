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
  environments: string[];
  fields: AccountCredentialField[];
}

export interface AccountConfig {
  enabled: boolean;
  label: string;
  environment: string;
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
    environments: ['demo', 'real'],
    fields: [
      { key: 'username', label: 'Username', type: 'text', required: true, placeholder: 'eToro username' },
      { key: 'password', label: 'Password', type: 'password', required: true, placeholder: 'eToro password' },
    ],
  },
  {
    id: 'mt5',
    name: 'MetaTrader 5',
    icon: 'show_chart',
    environments: ['demo', 'real'],
    fields: [
      { key: 'login', label: 'Login ID', type: 'number', required: true, placeholder: '12345678' },
      { key: 'password', label: 'Password', type: 'password', required: true, placeholder: 'MT5 password' },
      { key: 'server', label: 'Server', type: 'text', required: true, placeholder: 'MetaQuotes-Demo' },
    ],
  },
  {
    id: 'tradingview',
    name: 'TradingView',
    icon: 'monitoring',
    environments: ['demo', 'real'],
    fields: [
      { key: 'username', label: 'Username', type: 'text', required: true, placeholder: 'TradingView username' },
      { key: 'password', label: 'Password', type: 'password', required: true, placeholder: 'TradingView password' },
    ],
  },
];
