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
  /** MT5 only: an external EA is trading on this terminal; Operate must refuse to start. */
  externalEaActive?: boolean;
  credentials: Record<string, string>;
}

export interface AccountTestResult {
  ok: boolean;
  detail: string;
}

/** Position from eToro PnL endpoint */
export interface EtoroPosition {
  positionID: number;
  instrumentID: number;
  symbolFull?: string;
  instrumentDisplayName?: string;
  isBuy: boolean;
  amount: number;
  leverage: number;
  openRate: number;
  openDateTime: string;
  units: number;
  initialAmountInDollars?: number;
  stopLossRate?: number;
  takeProfitRate?: number;
  isTslEnabled?: boolean;
  totalFees?: number;
  totalExternalFees?: number;
  isNoStopLoss?: boolean;
  isNoTakeProfit?: boolean;
  unrealizedPnL?: {
    pnL: number;
    closeRate?: number;
    exposureInAccountCurrency?: number;
  };
}

/** Order from eToro PnL endpoint */
export interface EtoroOrder {
  orderID: number;
  instrumentID: number;
  symbolFull?: string;
  instrumentDisplayName?: string;
  isBuy: boolean;
  amount: number;
  rate: number;
}

export interface EtoroClosedTrade {
  id: number;
  instrumentId: number;
  orderId: number;
  symbolFull: string;
  instrumentDisplayName: string;
  isBuy: boolean;
  amount: number;
  initialInvestment: number;
  units: number;
  leverage: number;
  openRate: number;
  closeRate: number;
  stopLossRate?: number;
  takeProfitRate?: number;
  trailingStopLoss?: boolean;
  netProfit: number;
  totalFees: number;
  openDateTime: string;
  closeDateTime: string;
}

/** The clientPortfolio object inside the PnL response */
export interface EtoroClientPortfolio {
  credit: number;
  positions: EtoroPosition[];
  orders: EtoroOrder[];
  stockOrders: EtoroOrder[];
  entryOrders: EtoroOrder[];
  ordersForOpen: Array<{ amount: number; mirrorID?: number; totalExternalCosts?: number }>;
  mirrors: Array<{
    availableAmount?: number;
    closedPositionsNetProfit?: number;
    positions?: EtoroPosition[];
  }>;
}

/** Raw PnL payload from eToro — wraps clientPortfolio */
export interface EtoroPnlData {
  clientPortfolio: EtoroClientPortfolio;
}

/** MT5 position from the bridge */
export interface MT5Position {
  ticket: number;
  symbol: string;
  type: 'buy' | 'sell';
  volume: number;
  priceOpen: number;
  priceCurrent: number;
  sl: number;
  tp: number;
  profit: number;
  swap: number;
  commission: number;
  magic: number;
  comment: string;
  time: number;
  timeUpdate: number;
}

/** MT5 pending order from the bridge */
export interface MT5Order {
  ticket: number;
  symbol: string;
  type: number;
  volumeInitial: number;
  volumeCurrent: number;
  priceOpen: number;
  priceCurrent: number;
  sl: number;
  tp: number;
  magic: number;
  comment: string;
  time: number;
}

export interface MT5ClosedDeal {
  ticket: number;
  symbol: string;
  type: 'buy' | 'sell' | 'other';
  entry: 'in' | 'out' | 'inout' | 'other';
  volume: number;
  price: number;
  profit: number;
  swap: number;
  commission: number;
  net: number;
  magic: number;
  comment: string;
  time: number;
  /** Unix timestamp (seconds) of the position open deal. Present when the bridge exposes position_id. */
  timeIn?: number;
}

/** MT5 account info from the bridge */
export interface MT5AccountInfo {
  login: number;
  balance: number;
  equity: number;
  margin: number;
  marginFree: number;
  marginLevel: number;
  currency: string;
  server: string;
  leverage: number;
  tradeAllowed: boolean;
  tradeExpert?: boolean;
  tradeMode?: number;
}

/** Backend response from GET /accounts/:id/info — eToro variant */
export interface EtoroInfoResponse {
  platform?: 'etoro';
  environment: string;
  readonly: boolean;
  pnl: EtoroPnlData;
}

export interface EtoroClosedTradesResponse {
  platform: 'etoro';
  trades: EtoroClosedTrade[];
  available?: boolean;
  note?: string;
}

export type ManualTradeOrderType = 'buy' | 'sell' | 'buy_limit' | 'sell_limit';

export interface ManualTradeInstrument {
  symbol: string;
  label: string;
  group: string;
  instrumentId?: number;
  alias?: string;
  description?: string;
}

export interface ManualTradeConfigResponse {
  platform: 'etoro' | 'mt5';
  orderTypes: ManualTradeOrderType[];
  instruments: ManualTradeInstrument[];
}

export interface ManualTradeQuoteResponse {
  platform: 'etoro' | 'mt5';
  symbol: string;
  instrumentId?: number;
  bid: number;
  ask: number;
  last: number;
  spread: number;
  digits: number;
  timestamp: string | number;
  point?: number;
  volumeMin?: number;
  volumeMax?: number;
  volumeStep?: number;
  currencyBase?: string;
  currencyProfit?: string;
}

export interface ManualTradeSubmitRequest {
  orderType: ManualTradeOrderType;
  symbol?: string;
  instrumentId?: number;
  amount?: number;
  units?: number;
  volume?: number;
  leverage?: number;
  price?: number;
  stopLoss?: number;
  takeProfit?: number;
  comment?: string;
  deviation?: number;
}

export interface ManualTradeSubmitResponse {
  ok: boolean;
  status?: 'executed' | 'pending';
  code?: number;
  order?: number;
  deal?: number;
  comment?: string;
  result?: unknown;
}

export interface CloseAccountFailure {
  positionId: number;
  instrumentId: number;
  error: string;
}

export interface PendingClosePosition {
  positionId: number;
  instrumentId: number;
  closeOrderId?: number;
}

export interface CloseAccountPositionResponse {
  ok: boolean;
  status?: 'closed' | 'pending';
  closed?: boolean;
  closeOrderId?: number;
  result?: unknown;
}

export interface CloseAllAccountPositionsResponse {
  ok: boolean;
  failed?: number;
  closed?: number;
  pending?: number;
  failures?: CloseAccountFailure[];
  pendingPositions?: PendingClosePosition[];
}

/** Backend response from GET /accounts/:id/info — MT5 variant */
export interface MT5InfoResponse {
  platform: 'mt5';
  environment: string;
  readonly: boolean;
  environmentVerified?: boolean;
  automationAllowed?: boolean;
  automationReason?: string;
  accountInfo: MT5AccountInfo;
  positions: MT5Position[];
  orders: MT5Order[];
  closedDeals: MT5ClosedDeal[];
}

/** Union type for GET /accounts/:id/info */
export type AccountInfoResponse = EtoroInfoResponse | MT5InfoResponse;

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
    environments: [],
    fields: [
      { key: 'login', label: 'Login ID', type: 'number', required: true, placeholder: '12345678' },
      { key: 'password', label: 'Password', type: 'password', required: false, placeholder: 'MT5 password (only for auto-provision)' },
      { key: 'server', label: 'Server', type: 'text', required: true, placeholder: 'MetaQuotes-Demo' },
      { key: 'bridgePort', label: 'Bridge EA Port', type: 'number', required: false, placeholder: '8890 (port from EA inputs)' },
      { key: 'bridgeAuthToken', label: 'Bridge Auth Token', type: 'password', required: false, placeholder: 'Auth token from EA inputs (optional)' },
    ],
  },
];

export function getPlatformDef(platformId: string): PlatformDef | undefined {
  return PLATFORM_DEFS.find(p => p.id === platformId);
}
