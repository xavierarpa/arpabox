/** Accounts API — manage platform account configurations (ID-based, multi-account). */

import { Hono } from 'hono';
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings, resetSettings } from '../config.js';
import { credentialsConfigPath, loadMergedWorkspaceConfig, localConfigPath } from '../config-files.js';
import { getTerminalManager } from '../mt5/manager-singleton.js';
import { bridgeCall, bridgePost, autoConnect } from '../mt5/index.js';
import type { AccountInfoResponse, PositionResponse, OrderResponse } from '../mt5/types.js';

interface Mt5DealHistoryResponse {
  ticket: number;
  symbol: string;
  type: 'buy' | 'sell' | 'other';
  entry: 'in' | 'out' | 'inout' | 'other';
  volume: number;
  price: number;
  profit: number;
  swap: number;
  commission: number;
  magic: number;
  comment: string;
  time: number;
}

const accounts = new Hono();

const VALID_PLATFORMS = new Set(['etoro', 'mt5']);

/** Credential keys whose values must never leave the backend in list/detail responses. */
const SENSITIVE_KEYS = new Set(['password', 'apiKey', 'userKey', 'bridgeAuthToken']);
const MASK = '••••••••';

function redactCredentials(creds: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(creds)) {
    out[k] = SENSITIVE_KEYS.has(k) && v ? MASK : v;
  }
  return out;
}

function unredactCredentials(
  incoming: Record<string, string>,
  existing: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(incoming)) {
    out[k] = v === MASK ? (existing[k] ?? '') : v;
  }
  return out;
}

// ── eToro Instrument Cache ──────────────────────────────────────────────────

interface InstrumentInfo {
  symbolFull: string;
  instrumentDisplayName: string;
}

type EtoroEnvironment = 'demo' | 'real';

interface EtoroClosedTrade {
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

type ManualTradeOrderType = 'buy' | 'sell' | 'buy_limit' | 'sell_limit';

interface ManualTradeInstrument {
  symbol: string;
  label: string;
  group: string;
  instrumentId?: number;
  alias?: string;
  description?: string;
}

interface ManualTradeConfigResponse {
  platform: 'etoro' | 'mt5';
  orderTypes: ManualTradeOrderType[];
  instruments: ManualTradeInstrument[];
}

interface ManualTradeQuoteResponse {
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

interface Mt5SymbolInfoBridgeResponse {
  symbol: string;
  digits: number;
  point: number;
  bid: number;
  ask: number;
  spread: number;
  volume_min: number;
  volume_max: number;
  volume_step: number;
  trade_tick_size: number;
  trade_tick_value: number;
  swap_long: number;
  swap_short: number;
  currency_base: string;
  currency_profit: string;
}

interface Mt5TickBridgeResponse {
  symbol: string;
  bid: number;
  ask: number;
  last: number;
  volume: number;
  time: number;
  time_msc: number;
}

let instrumentCache: Map<number, InstrumentInfo> | null = null;
let instrumentCacheTs = 0;
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 h
const ETORO_HISTORY_MIN_DATE = '2000-01-01';
const ETORO_HISTORY_PAGE_SIZE = 200;
const ETORO_HISTORY_MAX_PAGES = 50;
const ETORO_CLOSE_CONFIRMATION_WAITS_MS = [0, 500, 1_500, 3_000, 5_000, 10_000];

function etoroTradeBaseUrl(env: EtoroEnvironment): string {
  return env === 'demo'
    ? 'https://public-api.etoro.com/api/v1/trading/execution/demo'
    : 'https://public-api.etoro.com/api/v1/trading/execution';
}

function digitsFromNumber(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const text = value.toString();
  const expIndex = text.indexOf('e-');
  if (expIndex >= 0) {
    return Number.parseInt(text.slice(expIndex + 2), 10) || 0;
  }
  const dotIndex = text.indexOf('.');
  return dotIndex >= 0 ? text.length - dotIndex - 1 : 0;
}

function coerceFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function positiveRequestNumber(value: unknown): number | undefined {
  const parsed = coerceFiniteNumber(value);
  return parsed != null && parsed > 0 ? parsed : undefined;
}

function loadManualTradeInstruments(platform: 'etoro' | 'mt5'): ManualTradeInstrument[] {
  const root = getSettings().workspaceRoot;
  const filePath = resolve(
    root,
    platform === 'etoro'
      ? 'scripts/platforms/etoro/config/instruments.json'
      : 'scripts/platforms/metatrader5/config/instruments.json',
  );
  if (!existsSync(filePath)) return [];

  const payload = JSON.parse(readFileSync(filePath, 'utf-8')) as {
    instruments?: Array<Record<string, unknown>>;
  };

  const instruments = (payload.instruments ?? []).map((inst) => {
    const symbol = String(inst.symbol ?? '');
    const alias = String(inst.alias ?? '');
    const description = String(inst.description ?? '');
    const group = String(inst.type ?? 'Other');
    const instrumentId = coerceFiniteNumber(inst.instrument_id);
    const labelSuffix = alias || description;
    return {
      symbol,
      label: labelSuffix ? `${symbol} (${labelSuffix})` : symbol,
      group,
      instrumentId: instrumentId != null ? instrumentId : undefined,
      alias: alias || undefined,
      description: description || undefined,
    } satisfies ManualTradeInstrument;
  }).filter((inst) => inst.symbol);

  instruments.sort((left, right) => {
    const groupCmp = left.group.localeCompare(right.group);
    return groupCmp !== 0 ? groupCmp : left.label.localeCompare(right.label);
  });

  return instruments;
}

async function getInstrumentMap(headers: Record<string, string>): Promise<Map<number, InstrumentInfo>> {
  if (instrumentCache && Date.now() - instrumentCacheTs < CACHE_TTL) return instrumentCache;
  try {
    const res = await fetch('https://public-api.etoro.com/api/v1/market-data/instruments', {
      headers: { ...headers, 'x-request-id': randomUUID() },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return instrumentCache ?? new Map();
    const body = (await res.json()) as {
      instrumentDisplayDatas: { instrumentID: number; symbolFull: string; instrumentDisplayName: string }[];
    };
    const map = new Map<number, InstrumentInfo>();
    for (const i of body.instrumentDisplayDatas) {
      map.set(i.instrumentID, { symbolFull: i.symbolFull, instrumentDisplayName: i.instrumentDisplayName });
    }
    instrumentCache = map;
    instrumentCacheTs = Date.now();
    return map;
  } catch {
    return instrumentCache ?? new Map();
  }
}

function buildEtoroHeaders(creds: Record<string, string>): Record<string, string> {
  return {
    'x-request-id': randomUUID(),
    'x-api-key': creds.apiKey,
    'x-user-key': creds.userKey,
  };
}

async function fetchEtoroPnlForEnvironment(
  headers: Record<string, string>,
  env: EtoroEnvironment,
): Promise<Response> {
  return fetch(`https://public-api.etoro.com/api/v1/trading/info/${env}/pnl`, {
    headers: { ...headers, 'x-request-id': randomUUID() },
    signal: AbortSignal.timeout(15_000),
  });
}

async function detectEtoroEnvironmentAndPnl(
  headers: Record<string, string>,
): Promise<{ env: EtoroEnvironment; pnlData: Record<string, unknown> } | null> {
  const [pnlDemo, pnlReal] = await Promise.allSettled([
    fetchEtoroPnlForEnvironment(headers, 'demo'),
    fetchEtoroPnlForEnvironment(headers, 'real'),
  ]);

  for (const [env, result] of [['demo', pnlDemo], ['real', pnlReal]] as const) {
    if (result.status === 'fulfilled' && result.value.ok) {
      return { env, pnlData: (await result.value.json()) as Record<string, unknown> };
    }
  }

  return null;
}

async function detectEtoroReadonly(headers: Record<string, string>): Promise<boolean> {
  // Probe the actual trading-execution endpoint with a deliberately invalid payload.
  // Status interpretation:
  //   401/403 -> token lacks trading scope (real read-only).
  //   400/422 -> token has trading scope but the payload is invalid (write-capable).
  //   Anything else -> assume not read-only (avoid false positives that block UI).
  try {
    const probeRes = await fetch('https://public-api.etoro.com/api/v1/trading/execution/demo', {
      method: 'POST',
      headers: {
        ...headers,
        'x-request-id': randomUUID(),
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal: AbortSignal.timeout(10_000),
    });
    return probeRes.status === 401 || probeRes.status === 403;
  } catch {
    return false;
  }
}

async function fetchEtoroTradeHistoryPage(
  headers: Record<string, string>,
  page?: number,
): Promise<Record<string, unknown>[]> {
  const params = new URLSearchParams({
    minDate: ETORO_HISTORY_MIN_DATE,
    pageSize: String(ETORO_HISTORY_PAGE_SIZE),
  });
  if (page != null) params.set('page', String(page));

  const res = await fetch(`https://public-api.etoro.com/api/v1/trading/info/trade/history?${params.toString()}`, {
    headers: { ...headers, 'x-request-id': randomUUID() },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`eToro trade history failed (${res.status}): ${body.slice(0, 200)}`);
  }

  return parseEtoroTradeHistoryItems(await res.json());
}

function parseEtoroTradeHistoryItems(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object');
  }
  return firstObjectArray(payload);
}

function etoroTradeHistoryKey(item: Record<string, unknown>): string {
  const positionId = pickNumber(item, ['positionId', 'positionID', 'tradeId', 'tradeID', 'orderId', 'orderID']);
  const closedAt = pickString(item, ['closeTimestamp', 'closeDateTime', 'closedAt', 'closeTime']);
  const invested = pickNumber(item, ['investment', 'initialInvestment', 'amount']);
  return `${positionId}:${closedAt}:${invested}`;
}

async function fetchEtoroTradeHistory(headers: Record<string, string>): Promise<Record<string, unknown>[]> {
  const seen = new Set<string>();
  const merged: Record<string, unknown>[] = [];

  const appendItems = (items: Record<string, unknown>[]): boolean => {
    let appended = false;
    for (const item of items) {
      const key = etoroTradeHistoryKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
      appended = true;
    }
    return appended;
  };

  const firstPage = await fetchEtoroTradeHistoryPage(headers);
  appendItems(firstPage);
  if (firstPage.length < ETORO_HISTORY_PAGE_SIZE) return merged;

  const secondPage = await fetchEtoroTradeHistoryPage(headers, 1);
  const secondPageWasUnique = appendItems(secondPage);
  if (secondPage.length < ETORO_HISTORY_PAGE_SIZE) return merged;

  for (let page = 2; page <= ETORO_HISTORY_MAX_PAGES; page += 1) {
    const items = await fetchEtoroTradeHistoryPage(headers, page);
    const appended = appendItems(items);
    if (!items.length || !appended || items.length < ETORO_HISTORY_PAGE_SIZE) break;
  }

  if (!secondPageWasUnique && merged.length === firstPage.length) {
    return merged;
  }

  return merged;
}

async function fetchEtoroRate(headers: Record<string, string>, instrumentId: number): Promise<Record<string, unknown>> {
  const res = await fetch(
    `https://public-api.etoro.com/api/v1/market-data/instruments/rates?instrumentIds=${instrumentId}`,
    {
      headers: { ...headers, 'x-request-id': randomUUID() },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`eToro rates failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const payload = await res.json() as { rates?: Array<Record<string, unknown>> };
  const rate = (payload.rates ?? []).find((item) => pickNumber(item, ['instrumentID', 'instrumentId']) === instrumentId)
    ?? payload.rates?.[0];
  if (!rate) {
    throw new Error('eToro rate not available for selected instrument');
  }
  return rate;
}

function firstObjectArray(value: unknown, depth = 0): Array<Record<string, unknown>> {
  if (depth > 4 || value == null) return [];
  if (Array.isArray(value)) {
    return value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object');
  }
  if (typeof value !== 'object') return [];

  const obj = value as Record<string, unknown>;
  for (const key of ['trades', 'items', 'history', 'data', 'results']) {
    const nested = obj[key];
    if (Array.isArray(nested)) {
      return nested.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object');
    }
  }
  for (const nested of Object.values(obj)) {
    const found = firstObjectArray(nested, depth + 1);
    if (found.length) return found;
  }
  return [];
}

function pickNumber(source: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  }
  return 0;
}

function pickString(source: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim() !== '') return value;
  }
  return '';
}

function pickBool(source: Record<string, unknown>, keys: string[]): boolean | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'boolean') return value;
  }
  return null;
}

function normalizeEtoroClosedTrades(history: unknown, imap: Map<number, InstrumentInfo>): EtoroClosedTrade[] {
  const trades = firstObjectArray(history);
  return trades.map((trade) => {
    const instrumentId = pickNumber(trade, ['instrumentID', 'instrumentId']);
    const info = imap.get(instrumentId);
    const amount = pickNumber(trade, ['investment', 'amount', 'investedAmount', 'initialAmountInDollars']);
    const initialInvestment = pickNumber(trade, ['initialInvestment', 'investment', 'amount', 'investedAmount', 'initialAmountInDollars']);
    const netProfit = pickNumber(trade, ['netProfit', 'profit', 'closedProfit', 'pnl', 'netPnL']);
    const totalFees = pickNumber(trade, ['totalFees', 'fees', 'commission', 'totalExternalFees']);
    const isBuy = pickBool(trade, ['isBuy']) ?? (pickString(trade, ['side', 'type']).toLowerCase() !== 'sell');
    return {
      id: pickNumber(trade, ['positionID', 'positionId', 'tradeID', 'tradeId', 'id', 'orderID', 'orderId']),
      instrumentId,
      orderId: pickNumber(trade, ['orderID', 'orderId']),
      symbolFull: pickString(trade, ['symbolFull', 'internalSymbolFull', 'symbol']) || info?.symbolFull || `#${instrumentId}`,
      instrumentDisplayName: pickString(trade, ['instrumentDisplayName', 'instrumentName']) || info?.instrumentDisplayName || `#${instrumentId}`,
      isBuy,
      amount,
      initialInvestment,
      units: pickNumber(trade, ['units', 'amountInUnits']),
      leverage: pickNumber(trade, ['leverage']),
      openRate: pickNumber(trade, ['openRate', 'openPrice', 'rateOpen']),
      closeRate: pickNumber(trade, ['closeRate', 'closePrice', 'rateClose']),
      stopLossRate: pickNumber(trade, ['stopLossRate']) || undefined,
      takeProfitRate: pickNumber(trade, ['takeProfitRate']) || undefined,
      trailingStopLoss: pickBool(trade, ['trailingStopLoss']) ?? undefined,
      netProfit,
      totalFees,
      openDateTime: pickString(trade, ['openDateTime', 'openTimestamp', 'openedAt', 'openTime', 'creationTime']),
      closeDateTime: pickString(trade, ['closeDateTime', 'closeTimestamp', 'closedAt', 'closeTime', 'closingTime']),
    };
  }).filter((trade) => trade.closeDateTime || trade.netProfit || trade.amount || trade.id)
    .sort((left, right) => String(right.closeDateTime).localeCompare(String(left.closeDateTime)));
}

function normalizeEtoroQuote(
  rate: Record<string, unknown>,
  instrumentId: number,
  info?: InstrumentInfo,
  fallbackSymbol = '',
): ManualTradeQuoteResponse {
  const bid = pickNumber(rate, ['bid', 'bidDiscounted']);
  const ask = pickNumber(rate, ['ask', 'askDiscounted']);
  const last = pickNumber(rate, ['lastExecution', 'bidDiscounted', 'askDiscounted']) || ((bid + ask) / 2);
  return {
    platform: 'etoro',
    symbol: fallbackSymbol || info?.symbolFull || `#${instrumentId}`,
    instrumentId,
    bid,
    ask,
    last,
    spread: Math.max(0, ask - bid),
    digits: Math.max(digitsFromNumber(bid), digitsFromNumber(ask), digitsFromNumber(last)),
    timestamp: pickString(rate, ['date']) || new Date().toISOString(),
  };
}

interface EtoroPositionTarget {
  positionId: number;
  instrumentId: number;
  orderId: number;
  units: number;
}

function extractEtoroPositionTargets(pnlData: Record<string, unknown>): EtoroPositionTarget[] {
  const cp = pnlData.clientPortfolio as Record<string, unknown> | undefined;
  if (!cp) return [];

  const targets: EtoroPositionTarget[] = [];
  for (const pos of (cp.positions as Array<Record<string, unknown>>) ?? []) {
    const positionId = Number(pos.positionID);
    const instrumentId = Number(pos.instrumentID);
    const orderId = Number(pos.orderID);
    if (Number.isFinite(positionId) && Number.isFinite(instrumentId)) {
      targets.push({
        positionId,
        instrumentId,
        orderId: Number.isFinite(orderId) ? orderId : 0,
        units: pickNumber(pos, ['units', 'initialUnits', 'lotCount']),
      });
    }
  }
  for (const mirror of (cp.mirrors as Array<Record<string, unknown>>) ?? []) {
    for (const pos of (mirror.positions as Array<Record<string, unknown>>) ?? []) {
      const positionId = Number(pos.positionID);
      const instrumentId = Number(pos.instrumentID);
      const orderId = Number(pos.orderID);
      if (Number.isFinite(positionId) && Number.isFinite(instrumentId)) {
        targets.push({
          positionId,
          instrumentId,
          orderId: Number.isFinite(orderId) ? orderId : 0,
          units: pickNumber(pos, ['units', 'initialUnits', 'lotCount']),
        });
      }
    }
  }

  return targets;
}

function findEtoroPositionTarget(
  pnlData: Record<string, unknown>,
  positionId: number,
): EtoroPositionTarget | null {
  return extractEtoroPositionTargets(pnlData).find((target) => target.positionId === positionId) ?? null;
}

function findEtoroPositionTargetByOrderId(
  pnlData: Record<string, unknown>,
  orderId: number,
): EtoroPositionTarget | null {
  return extractEtoroPositionTargets(pnlData).find((target) => target.orderId === orderId) ?? null;
}

function isEtoroFullClose(targetUnits: number, requestedUnits?: number): boolean {
  if (requestedUnits == null) return true;
  if (!Number.isFinite(targetUnits) || targetUnits <= 0) return false;
  const tolerance = Math.max(1e-9, targetUnits * 1e-6);
  return requestedUnits >= targetUnits - tolerance;
}

function extractEtoroCloseOrderId(result: Record<string, unknown>): number | undefined {
  const orderForClose = result.orderForClose;
  if (!orderForClose || typeof orderForClose !== 'object') return undefined;
  const orderId = pickNumber(orderForClose as Record<string, unknown>, ['orderID', 'orderId']);
  return orderId > 0 ? orderId : undefined;
}

async function closeEtoroPosition(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  positionId: number,
  instrumentId: number,
  unitsToDeduct?: number,
): Promise<Record<string, unknown>> {
  const body: Record<string, unknown> = {
    InstrumentID: instrumentId,
  };
  if (unitsToDeduct != null && Number.isFinite(unitsToDeduct) && unitsToDeduct > 0) {
    body.UnitsToDeduct = unitsToDeduct;
  }

  const res = await fetch(
    `${etoroTradeBaseUrl(env)}/market-close-orders/positions/${positionId}`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'x-request-id': randomUUID(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    },
  );

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`eToro close failed (${res.status}): ${body.slice(0, 200)}`);
  }

  return await res.json() as Record<string, unknown>;
}

async function waitForEtoroPositionsToDisappear(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  positionIds: number[],
): Promise<Set<number>> {
  const remaining = new Set(positionIds.filter((positionId) => Number.isFinite(positionId)));
  if (!remaining.size) return remaining;

  for (const waitMs of ETORO_CLOSE_CONFIRMATION_WAITS_MS) {
    if (waitMs > 0) await delay(waitMs);
    const pnlRes = await fetchEtoroPnlForEnvironment(headers, env);
    if (!pnlRes.ok) continue;

    const pnlData = await pnlRes.json() as Record<string, unknown>;
    for (const positionId of [...remaining]) {
      if (!findEtoroPositionTarget(pnlData, positionId)) {
        remaining.delete(positionId);
      }
    }
    if (!remaining.size) break;
  }

  return remaining;
}

async function waitForEtoroPositionToDisappear(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  positionId: number,
): Promise<boolean> {
  const remaining = await waitForEtoroPositionsToDisappear(headers, env, [positionId]);
  return remaining.size === 0;
}

async function cancelEtoroOrder(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  orderId: number,
): Promise<void> {
  const paths = [
    `${etoroTradeBaseUrl(env)}/market-open-orders/${orderId}`,
    `${etoroTradeBaseUrl(env)}/limit-orders/${orderId}`,
    `${etoroTradeBaseUrl(env)}/market-close-orders/${orderId}`,
  ];

  let lastError = 'eToro order cancellation failed';
  for (const path of paths) {
    const res = await fetch(path, {
      method: 'DELETE',
      headers: { ...headers, 'x-request-id': randomUUID() },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return;
    const body = await res.text().catch(() => '');
    lastError = `eToro cancel failed (${res.status}): ${body.slice(0, 200)}`;
    if (![400, 404].includes(res.status)) break;
  }

  throw new Error(lastError);
}

async function postEtoroExecution(
  headers: Record<string, string>,
  path: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  const res = await fetch(path, {
    method: 'POST',
    headers: {
      ...headers,
      'x-request-id': randomUUID(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text().catch(() => '');
  if (!res.ok) {
    throw new Error(`eToro execution failed (${res.status}): ${text.slice(0, 200)}`);
  }
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function openEtoroOrderByAmount(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  instrumentId: number,
  amount: number,
  isBuy: boolean,
  leverage: number,
  stopLossRate?: number,
  takeProfitRate?: number,
): Promise<unknown> {
  return postEtoroExecution(headers, `${etoroTradeBaseUrl(env)}/market-open-orders/by-amount`, {
    InstrumentID: instrumentId,
    Amount: amount,
    IsBuy: isBuy,
    Leverage: leverage,
    ...(stopLossRate ? { StopLossRate: stopLossRate } : {}),
    ...(takeProfitRate ? { TakeProfitRate: takeProfitRate } : {}),
  });
}

async function openEtoroOrderByUnits(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  instrumentId: number,
  units: number,
  isBuy: boolean,
  leverage: number,
  stopLossRate?: number,
  takeProfitRate?: number,
): Promise<unknown> {
  return postEtoroExecution(headers, `${etoroTradeBaseUrl(env)}/market-open-orders/by-units`, {
    InstrumentID: instrumentId,
    AmountInUnits: units,
    IsBuy: isBuy,
    Leverage: leverage,
    ...(stopLossRate ? { StopLossRate: stopLossRate } : {}),
    ...(takeProfitRate ? { TakeProfitRate: takeProfitRate } : {}),
  });
}

async function placeEtoroLimitOrder(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  instrumentId: number,
  rate: number,
  isBuy: boolean,
  amount: number,
  leverage: number,
  stopLossRate?: number,
  takeProfitRate?: number,
): Promise<unknown> {
  return postEtoroExecution(headers, `${etoroTradeBaseUrl(env)}/limit-orders`, {
    InstrumentID: instrumentId,
    Rate: rate,
    Amount: amount,
    IsBuy: isBuy,
    Leverage: leverage,
    ...(stopLossRate ? { StopLossRate: stopLossRate } : {}),
    ...(takeProfitRate ? { TakeProfitRate: takeProfitRate } : {}),
  });
}

async function fetchEtoroOpenOrderInfo(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  orderId: number,
): Promise<Record<string, unknown>> {
  const basePath = env === 'demo'
    ? `https://public-api.etoro.com/api/v1/trading/info/demo/orders/${orderId}`
    : `https://public-api.etoro.com/api/v1/trading/info/real/orders/${orderId}`;

  const res = await fetch(basePath, {
    headers: { ...headers, 'x-request-id': randomUUID() },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`eToro order lookup failed (${res.status}): ${body.slice(0, 200)}`);
  }

  return await res.json() as Record<string, unknown>;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchEtoroOpenOrderInfoWithRetry(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  orderId: number,
): Promise<Record<string, unknown>> {
  let lastError: unknown = null;

  for (const waitMs of [0, 750, 1_500]) {
    if (waitMs > 0) await delay(waitMs);
    try {
      return await fetchEtoroOpenOrderInfo(headers, env, orderId);
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('InsufficientPermissions')) throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`eToro order lookup failed for ${orderId}`);
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function asObjectArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    : [];
}

function extractEtoroCreatedOrder(result: unknown): Record<string, unknown> | null {
  return asObject(asObject(result)?.orderForOpen);
}

function buildEtoroTradeComment(orderId: number, statusId: number, positions: Record<string, unknown>[]): string {
  const firstPositionId = positions.length ? pickNumber(positions[0], ['positionID', 'positionId']) : 0;
  if (statusId === 1) {
    return firstPositionId > 0
      ? `Executed on eToro. Order ${orderId}, position ${firstPositionId}`
      : `Executed on eToro. Order ${orderId}`;
  }
  if (statusId === 0) return `Accepted by eToro and pending execution. Order ${orderId}`;
  if (statusId === 4) {
    return firstPositionId > 0
      ? `Partially executed on eToro. Order ${orderId}, position ${firstPositionId}`
      : `eToro returned an intermediate status for order ${orderId}.`;
  }
  return `Submitted to eToro. Order ${orderId}, status ${statusId}`;
}

async function findLiveEtoroPositionForOrder(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  orderId: number,
): Promise<EtoroPositionTarget | null> {
  const pnlRes = await fetchEtoroPnlForEnvironment(headers, env);
  if (!pnlRes.ok) return null;

  const pnlData = await pnlRes.json() as Record<string, unknown>;
  return findEtoroPositionTargetByOrderId(pnlData, orderId);
}

function etoroTradingPermissionHint(env: EtoroEnvironment): string {
  return env === 'demo'
    ? 'The user token may be missing demo write permission (scope 203).'
    : 'The user token may be missing real write permission (scope 202).';
}

function enrichPositions(positions: Array<Record<string, unknown>>, map: Map<number, InstrumentInfo>): void {
  for (const pos of positions) {
    const info = map.get(pos.instrumentID as number);
    if (info) {
      pos.symbolFull = info.symbolFull;
      pos.instrumentDisplayName = info.instrumentDisplayName;
    }
  }
}

function enrichOrders(orders: Array<Record<string, unknown>>, map: Map<number, InstrumentInfo>): void {
  for (const o of orders) {
    const info = map.get(o.instrumentID as number);
    if (info) {
      o.symbolFull = info.symbolFull;
      o.instrumentDisplayName = info.instrumentDisplayName;
    }
  }
}

interface AccountEntry {
  id: string;
  platform: string;
  label: string;
  environment: string;
  enabled: boolean;
  credentials: Record<string, string>;
}

function tomlPath(): string {
  return localConfigPath(getSettings().workspaceRoot);
}

function credentialsPath(): string {
  return credentialsConfigPath(getSettings().workspaceRoot);
}

function readToml(): Record<string, unknown> {
  const data = loadMergedWorkspaceConfig(getSettings().workspaceRoot);

  // Merge credentials from separate file
  const cp = credentialsPath();
  if (existsSync(cp)) {
    const creds = parseToml(readFileSync(cp, 'utf-8')) as Record<string, unknown>;
    const credsAccounts = (creds.accounts ?? {}) as Record<string, Record<string, string>>;
    const mainAccounts = (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
    for (const [id, secrets] of Object.entries(credsAccounts)) {
      if (mainAccounts[id]) {
        mainAccounts[id].credentials = secrets;
      }
    }
  }

  return data;
}

function writeToml(data: Record<string, unknown>): void {
  // Extract credentials into separate file, strip from main toml
  const accounts = (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
  const creds: Record<string, unknown> = { accounts: {} };
  const credsAccounts = creds.accounts as Record<string, unknown>;

  for (const [id, acct] of Object.entries(accounts)) {
    if (acct.credentials) {
      credsAccounts[id] = acct.credentials;
      delete acct.credentials;
    }
  }

  writeFileSync(tomlPath(), stringifyToml(data), 'utf-8');
  if (Object.keys(credsAccounts).length > 0) {
    writeFileSync(credentialsPath(), stringifyToml(creds), 'utf-8');
  } else if (existsSync(credentialsPath())) {
    rmSync(credentialsPath(), { force: true });
  }
  resetSettings();
}

function getAccountsSection(data: Record<string, unknown>): Record<string, Record<string, unknown>> {
  return (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
}

function toEntry(id: string, raw: Record<string, unknown>): AccountEntry {
  return {
    id,
    platform: (raw.platform as string) ?? '',
    label: (raw.label as string) ?? '',
    environment: (raw.environment as string) ?? '',
    enabled: (raw.enabled as boolean) ?? false,
    credentials: (raw.credentials as Record<string, string>) ?? {},
  };
}

function shortId(): string {
  return randomUUID().slice(0, 8);
}

function clearMt5BridgeMetadata(creds: Record<string, string>): Record<string, string> {
  const next = { ...creds };
  delete next.bridgePort;
  delete next.bridgeAuthToken;
  return next;
}

function hasMt5AutoConnectCredentials(creds: Record<string, string>): boolean {
  return !!creds.login && !!creds.server && !!creds.password;
}

function mt5ConnectionChanged(
  existing: Record<string, string>,
  next: Record<string, string>,
): boolean {
  return existing.login !== next.login
    || existing.server !== next.server
    || existing.password !== next.password;
}

async function stopManagedMt5Account(accountId: string, deletePortable = false): Promise<void> {
  const tm = getTerminalManager();
  await tm.remove(accountId, { deletePortable });
}

async function autoConnectMt5Account(accountId: string, creds: Record<string, string>): Promise<{
  ok: boolean;
  detail: string;
  method?: string;
  port?: number;
}> {
  if (!hasMt5AutoConnectCredentials(creds)) {
    return { ok: false, detail: 'Missing password for automatic MT5 provisioning' };
  }

  return autoConnect(accountId, parseInt(creds.login, 10), creds.server, creds.password);
}

async function requireMt5LiveInstance(accountId: string, creds: Record<string, string>) {
  if (!creds.login || !creds.server) {
    throw new Error('Missing MT5 credentials (login, server)');
  }

  const connectResult = await autoConnect(accountId, parseInt(creds.login, 10), creds.server, creds.password);
  if (!connectResult.ok) {
    throw new Error(connectResult.detail);
  }

  const tm = getTerminalManager();
  const instance = tm.getInstance(accountId);
  if (!instance || (instance.status !== 'running' && instance.status !== 'unhealthy')) {
    throw new Error('Terminal not running after auto-connect.');
  }

  return instance;
}

// ── GET / — list all accounts ───────────────────────────────────────────────

accounts.get('/', (c) => {
  const data = readToml();
  const section = getAccountsSection(data);
  const entries: AccountEntry[] = Object.entries(section).map(([id, raw]) => {
    const e = toEntry(id, raw);
    e.credentials = redactCredentials(e.credentials);
    return e;
  });
  return c.json(entries);
});

// ── GET /raw/:id — load a single account with raw credentials ───────────────

accounts.get('/raw/:id', (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);
  return c.json(toEntry(id, section[id]));
});

// ── POST / — create new account ─────────────────────────────────────────────

accounts.post('/', async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const platform = body.platform as string;
  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return c.json({ error: `Invalid platform. Valid: ${[...VALID_PLATFORMS].sort().join(', ')}` }, 400);
  }
  const id = shortId();
  const entry: Omit<AccountEntry, 'id'> = {
    platform,
    label: (body.label as string) ?? '',
    environment: (body.environment as string) ?? '',
    enabled: (body.enabled as boolean) ?? true,
    credentials: (body.credentials as Record<string, string>) ?? {},
  };
  const data = readToml();
  if (!data.accounts) data.accounts = {};
  (data.accounts as Record<string, unknown>)[id] = entry;
  writeToml(data);

  let bridge: { ok: boolean; detail: string; method?: string; port?: number } | undefined;
  if (entry.platform === 'mt5' && entry.enabled) {
    try {
      bridge = await autoConnectMt5Account(id, entry.credentials);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      bridge = { ok: false, detail: `Automatic MT5 connection failed: ${msg}` };
    }
  }

  return c.json({ id, ...entry, bridge }, 201);
});

// ── PUT /:id — update account ───────────────────────────────────────────────

accounts.put('/:id', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const body = await c.req.json<Record<string, unknown>>();
  const existing = section[id];
  const existingCreds = (existing.credentials as Record<string, string>) ?? {};
  const incomingCreds = (body.credentials as Record<string, string>) ?? existingCreds;
  const nextCreds = unredactCredentials(incomingCreds, existingCreds);
  const shouldReconnectMt5 = existing.platform === 'mt5' && mt5ConnectionChanged(existingCreds, nextCreds);
  const enabled = (body.enabled as boolean) ?? (existing.enabled as boolean);
  const updated = {
    platform: existing.platform, // platform cannot change
    label: body.label ?? existing.label,
    environment: body.environment ?? existing.environment,
    enabled,
    credentials: existing.platform === 'mt5' && (!enabled || shouldReconnectMt5)
      ? clearMt5BridgeMetadata(nextCreds)
      : nextCreds,
  };

  if (existing.platform === 'mt5' && (!enabled || shouldReconnectMt5)) {
    await stopManagedMt5Account(id);
  }

  (data.accounts as Record<string, unknown>)[id] = updated;
  writeToml(data);

  let bridge: { ok: boolean; detail: string; method?: string; port?: number } | undefined;
  if (existing.platform === 'mt5' && enabled) {
    try {
      bridge = await autoConnectMt5Account(id, updated.credentials as Record<string, string>);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      bridge = { ok: false, detail: `Automatic MT5 connection failed: ${msg}` };
    }
  }

  return c.json({ status: 'saved', bridge });
});

// ── DELETE /:id ─────────────────────────────────────────────────────────────

accounts.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = data.accounts as Record<string, unknown> | undefined;
  if (!section?.[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id] as Record<string, unknown>);
  if (account.platform === 'mt5') {
    await stopManagedMt5Account(id, true);
  }

  delete section[id];
  if (!Object.keys(section).length) delete data.accounts;
  writeToml(data);
  return c.json({ status: 'deleted' });
});

// ── POST /:id/test ──────────────────────────────────────────────────────────

accounts.post('/:id/test', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (!account.enabled) return c.json({ ok: false, detail: 'Account not enabled' });

  const creds = account.credentials;

  if (account.platform === 'etoro') {
    if (!creds.apiKey || !creds.userKey) return c.json({ ok: false, detail: 'Missing API Key or User Key' });
    try {
      const res = await fetch('https://public-api.etoro.com/api/v1/watchlists', {
        method: 'GET',
        headers: {
          'x-request-id': randomUUID(),
          'x-api-key': creds.apiKey,
          'x-user-key': creds.userKey,
        },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        return c.json({ ok: true, detail: `Connected (HTTP ${res.status})` });
      }
      const body = await res.text().catch(() => '');
      return c.json({ ok: false, detail: `eToro API returned ${res.status}: ${body.slice(0, 120)}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ ok: false, detail: `Connection failed: ${msg}` });
    }
  }

  if (account.platform === 'mt5') {
    if (!creds.login || !creds.server) return c.json({ ok: false, detail: 'Missing login or server' });
    try {
      const result = await autoConnect(id, parseInt(creds.login, 10), creds.server, creds.password);
      if (!result.ok) return c.json({ ok: false, detail: result.detail });
      return c.json({ ok: true, detail: `Connected (${result.method}): port ${result.port}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ ok: false, detail: `MT5 bridge error: ${msg}` });
    }
  }

  return c.json({ ok: false, detail: 'Unknown platform' });
});

accounts.get('/:id/manual-trade/config', (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (account.platform !== 'etoro' && account.platform !== 'mt5') {
    return c.json({ error: 'Manual trading is not available for this platform' }, 400);
  }

  const platform = account.platform as 'etoro' | 'mt5';
  const response: ManualTradeConfigResponse = {
    platform,
    orderTypes: ['buy', 'sell', 'buy_limit', 'sell_limit'],
    instruments: loadManualTradeInstruments(platform),
  };

  return c.json(response);
});

accounts.get('/:id/manual-trade/quote', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (account.platform === 'etoro') {
    const instrumentId = Number(c.req.query('instrumentId') ?? 0);
    if (!Number.isFinite(instrumentId) || instrumentId <= 0) {
      return c.json({ error: 'instrumentId query parameter is required' }, 400);
    }

    const creds = account.credentials;
    if (!creds.apiKey || !creds.userKey) {
      return c.json({ error: 'Missing API Key or User Key' }, 400);
    }

    try {
      const headers = buildEtoroHeaders(creds);
      const [rate, imap] = await Promise.all([
        fetchEtoroRate(headers, instrumentId),
        getInstrumentMap(headers),
      ]);
      const symbol = (c.req.query('symbol') ?? '').trim();
      return c.json(normalizeEtoroQuote(rate, instrumentId, imap.get(instrumentId), symbol));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: `eToro quote error: ${msg}` }, 502);
    }
  }

  if (account.platform === 'mt5') {
    const symbol = (c.req.query('symbol') ?? '').trim();
    if (!symbol) {
      return c.json({ error: 'symbol query parameter is required' }, 400);
    }

    try {
      const instance = await requireMt5LiveInstance(id, account.credentials);
      const [tick, info] = await Promise.all([
        bridgeCall<Mt5TickBridgeResponse>(instance, `/api/tick?symbol=${encodeURIComponent(symbol)}`),
        bridgeCall<Mt5SymbolInfoBridgeResponse>(instance, `/api/symbol-info?symbol=${encodeURIComponent(symbol)}`),
      ]);
      const response: ManualTradeQuoteResponse = {
        platform: 'mt5',
        symbol,
        bid: tick.bid,
        ask: tick.ask,
        last: tick.last || ((tick.bid + tick.ask) / 2),
        spread: Math.max(0, tick.ask - tick.bid),
        digits: info.digits,
        timestamp: tick.time_msc || (tick.time * 1000),
        point: info.point,
        volumeMin: info.volume_min,
        volumeMax: info.volume_max,
        volumeStep: info.volume_step,
        currencyBase: info.currency_base,
        currencyProfit: info.currency_profit,
      };
      return c.json(response);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: `MT5 quote error: ${msg}` }, 502);
    }
  }

  return c.json({ error: 'Unknown platform' }, 400);
});

accounts.post('/:id/manual-trade', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, unknown>>();
  const orderType = body.orderType as ManualTradeOrderType;
  if (!['buy', 'sell', 'buy_limit', 'sell_limit'].includes(orderType)) {
    return c.json({ error: 'Unsupported order type' }, 400);
  }

  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (account.platform === 'etoro') {
    const creds = account.credentials;
    if (!creds.apiKey || !creds.userKey) {
      return c.json({ error: 'Missing API Key or User Key' }, 400);
    }

    const headers = buildEtoroHeaders(creds);
    const env = (account.environment === 'demo' || account.environment === 'real')
      ? account.environment as EtoroEnvironment
      : (await detectEtoroEnvironmentAndPnl(headers))?.env;

    if (!env) {
      return c.json({ error: 'Could not detect eToro environment' }, 502);
    }
    if (await detectEtoroReadonly(headers)) {
      return c.json({ error: 'eToro account is read-only' }, 403);
    }

    const instrumentId = positiveRequestNumber(body.instrumentId);
    if (!instrumentId) {
      return c.json({ error: 'instrumentId is required' }, 400);
    }

    const leverage = Math.max(1, Math.trunc(positiveRequestNumber(body.leverage) ?? 1));
    const amount = positiveRequestNumber(body.amount);
    const units = positiveRequestNumber(body.units);
    const price = positiveRequestNumber(body.price);
    const stopLoss = positiveRequestNumber(body.stopLoss);
    const takeProfit = positiveRequestNumber(body.takeProfit);

    try {
      let result: unknown;
      if (orderType === 'buy' || orderType === 'sell') {
        const isBuy = orderType === 'buy';
        if (units) {
          result = await openEtoroOrderByUnits(headers, env, instrumentId, units, isBuy, leverage, stopLoss, takeProfit);
        } else if (amount) {
          result = await openEtoroOrderByAmount(headers, env, instrumentId, amount, isBuy, leverage, stopLoss, takeProfit);
        } else {
          return c.json({ error: 'amount or units is required for eToro market orders' }, 400);
        }
      } else {
        const isBuy = orderType === 'buy_limit';
        if (!amount) {
          return c.json({ error: 'amount is required for eToro limit orders' }, 400);
        }
        if (!price) {
          return c.json({ error: 'price is required for limit orders' }, 400);
        }
        result = await placeEtoroLimitOrder(headers, env, instrumentId, price, isBuy, amount, leverage, stopLoss, takeProfit);
      }

      if (orderType === 'buy' || orderType === 'sell') {
        const createdOrder = extractEtoroCreatedOrder(result);
        const orderId = createdOrder ? pickNumber(createdOrder, ['orderID', 'orderId']) : 0;
        const createdStatusId = createdOrder ? pickNumber(createdOrder, ['statusID', 'statusId']) : 0;

        if (orderId > 0) {
          try {
            const orderInfo = await fetchEtoroOpenOrderInfoWithRetry(headers, env, orderId);
            const statusId = pickNumber(orderInfo, ['statusID', 'statusId']) || createdStatusId;
            const errorMessage = pickString(orderInfo, ['errorMessage']);
            const errorCode = pickNumber(orderInfo, ['errorCode']);
            const positions = asObjectArray(orderInfo.positions);

            const livePosition = await findLiveEtoroPositionForOrder(headers, env, orderId);
            if (livePosition) {
              return c.json({
                ok: true,
                status: 'executed',
                order: orderId,
                comment: `Executed on eToro. Order ${orderId}, position ${livePosition.positionId}`,
                result: {
                  created: result,
                  orderInfo,
                  livePosition,
                },
              });
            }

            if (errorMessage || errorCode || statusId === 3) {
              const suffix = errorCode ? ` (code ${errorCode})` : '';
              return c.json({ error: errorMessage || `eToro rejected order ${orderId}${suffix}` }, 502);
            }

            const status = statusId === 1 || (statusId === 4 && positions.length > 0)
              ? 'executed'
              : 'pending';

            return c.json({
              ok: true,
              status,
              order: orderId,
              comment: buildEtoroTradeComment(orderId, statusId, positions),
              result: {
                created: result,
                orderInfo,
              },
            });
          } catch (lookupErr: unknown) {
            const lookupMsg = lookupErr instanceof Error ? lookupErr.message : String(lookupErr);
            const livePosition = await findLiveEtoroPositionForOrder(headers, env, orderId);
            if (livePosition) {
              return c.json({
                ok: true,
                status: 'executed',
                order: orderId,
                comment: `Executed on eToro. Order ${orderId}, position ${livePosition.positionId}`,
                result: {
                  created: result,
                  lookupError: lookupMsg,
                  livePosition,
                },
              });
            }

            return c.json({
              ok: true,
              status: 'pending',
              order: orderId,
              comment: `Submitted to eToro. Order ${orderId}. Confirmation is still pending.`,
              result: {
                created: result,
                lookupError: lookupMsg,
              },
            });
          }
        }

        if (createdStatusId === 3) {
          return c.json({ error: 'eToro returned a rejected order response.' }, 502);
        }

        return c.json({
          ok: true,
          status: 'pending',
          comment: 'Submitted to eToro.',
          result,
        });
      }

      return c.json({ ok: true, status: 'pending', comment: 'eToro MIT order created.', result });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('InsufficientPermissions')) {
        return c.json({ error: `${msg}. ${etoroTradingPermissionHint(env)}` }, 403);
      }
      return c.json({ error: msg }, 500);
    }
  }

  if (account.platform === 'mt5') {
    const symbol = String(body.symbol ?? '').trim();
    if (!symbol) {
      return c.json({ error: 'symbol is required' }, 400);
    }

    const volume = positiveRequestNumber(body.volume);
    if (!volume) {
      return c.json({ error: 'volume is required for MT5 orders' }, 400);
    }

    const price = positiveRequestNumber(body.price);
    const stopLoss = positiveRequestNumber(body.stopLoss) ?? 0;
    const takeProfit = positiveRequestNumber(body.takeProfit) ?? 0;
    const deviation = Math.max(1, Math.trunc(positiveRequestNumber(body.deviation) ?? 20));
    const comment = String(body.comment ?? 'ArpaBox manual').slice(0, 31);

    if ((orderType === 'buy_limit' || orderType === 'sell_limit') && !price) {
      return c.json({ error: 'price is required for MT5 limit orders' }, 400);
    }

    try {
      const instance = await requireMt5LiveInstance(id, account.credentials);
      const result = await bridgePost<Record<string, unknown>>(instance, '/api/open-position', {
        orderType,
        symbol,
        volume,
        price: price ?? 0,
        sl: stopLoss,
        tp: takeProfit,
        deviation,
        comment,
      });
      return c.json(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: `MT5 trade error: ${msg}` }, 500);
    }
  }

  return c.json({ error: 'Unknown platform' }, 400);
});

// ── GET /:id/info — fetch live account info (portfolio, PnL) ────────────────

accounts.get('/:id/info', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  const creds = account.credentials;

  if (account.platform === 'etoro') {
    if (!creds.apiKey || !creds.userKey) {
      return c.json({ error: 'Missing API Key or User Key' }, 400);
    }
    const headers = buildEtoroHeaders(creds);
    try {
      const resolved = await detectEtoroEnvironmentAndPnl(headers);
      if (!resolved) {
        return c.json({ error: 'Could not fetch PnL data from eToro' }, 502);
      }
      const { env: pnlEnv, pnlData } = resolved;

      // Persist detected environment back to TOML if it differs
      if (pnlEnv && account.environment !== pnlEnv) {
        const freshData = readToml();
        const freshSection = getAccountsSection(freshData);
        if (freshSection[id]) {
          freshSection[id].environment = pnlEnv;
          writeToml(freshData);
        }
      }

      // Detect readonly vs readwrite by probing a write endpoint.
      // POST /watchlists with invalid body: 403 = readonly key, anything else = readwrite.
      const readonly = await detectEtoroReadonly(headers);

      // Enrich positions & orders with instrument names
      const pnl = pnlData as Record<string, unknown>;
      const cp = pnl.clientPortfolio as Record<string, unknown> | undefined;
      if (cp) {
        const imap = await getInstrumentMap(headers);
        if (imap.size > 0) {
          enrichPositions((cp.positions as Array<Record<string, unknown>>) ?? [], imap);
          enrichOrders((cp.orders as Array<Record<string, unknown>>) ?? [], imap);
          enrichOrders((cp.stockOrders as Array<Record<string, unknown>>) ?? [], imap);
          enrichOrders((cp.entryOrders as Array<Record<string, unknown>>) ?? [], imap);
          // Also enrich mirror positions
          for (const m of (cp.mirrors as Array<Record<string, unknown>>) ?? []) {
            enrichPositions((m.positions as Array<Record<string, unknown>>) ?? [], imap);
          }
        }
      }

      return c.json({ environment: pnlEnv, readonly, pnl: pnlData });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: `eToro API error: ${msg}` }, 502);
    }
  }

  if (account.platform === 'mt5') {
    if (!creds.login || !creds.server) {
      return c.json({ error: 'Missing MT5 credentials (login, server)' }, 400);
    }
    try {
      // Auto-connect: detect running EA or provision a portable terminal
      const connectResult = await autoConnect(id, parseInt(creds.login, 10), creds.server, creds.password);
      if (!connectResult.ok) {
        return c.json({ error: connectResult.detail }, 503);
      }

      const tm = getTerminalManager();
      const instance = tm.getInstance(id);
      if (!instance || (instance.status !== 'running' && instance.status !== 'unhealthy')) {
        return c.json({ error: 'Terminal not running after auto-connect.' }, 503);
      }

      // Fetch account info, positions, and orders in parallel via EA bridge
      const historyFrom = Math.floor(Date.now() / 1000) - (30 * 24 * 60 * 60);
      const [accountInfo, positions, orders, deals] = await Promise.all([
        bridgeCall<AccountInfoResponse>(instance, '/api/account-info'),
        bridgeCall<PositionResponse[]>(instance, '/api/positions'),
        bridgeCall<OrderResponse[]>(instance, '/api/orders'),
        bridgeCall<Mt5DealHistoryResponse[]>(instance, `/api/history/deals?from=${historyFrom}`),
      ]);

      const closedDeals = (deals ?? [])
        .filter((deal) => deal.entry === 'out' || deal.entry === 'inout')
        .sort((left, right) => right.time - left.time)
        .slice(0, 100);

      // Detect environment from server name
      const serverName = accountInfo.server ?? creds.server;
      const detectedEnv = /demo/i.test(serverName) ? 'demo' : 'real';

      // Persist detected environment if it differs
      if (account.environment !== detectedEnv) {
        const freshData = readToml();
        const freshSection = getAccountsSection(freshData);
        if (freshSection[id]) {
          freshSection[id].environment = detectedEnv;
          writeToml(freshData);
        }
      }

      // trade_allowed = false means investor (read-only) password
      const readonly = !accountInfo.trade_allowed;

      return c.json({
        platform: 'mt5',
        environment: detectedEnv,
        readonly,
        accountInfo: {
          login: accountInfo.login,
          balance: accountInfo.balance,
          equity: accountInfo.equity,
          margin: accountInfo.margin,
          marginFree: accountInfo.free_margin,
          marginLevel: accountInfo.margin_level,
          currency: accountInfo.currency,
          server: accountInfo.server,
          leverage: accountInfo.leverage,
          tradeAllowed: accountInfo.trade_allowed,
        },
        positions: (positions ?? []).map((p) => ({
          ticket: p.ticket,
          symbol: p.symbol,
          type: p.type,
          volume: p.volume,
          priceOpen: p.open_price,
          priceCurrent: p.current_price,
          sl: p.sl,
          tp: p.tp,
          profit: p.profit,
          swap: p.swap,
          commission: 0,
          magic: p.magic,
          comment: p.comment,
          time: p.open_time,
        })),
        orders: (orders ?? []).map((o) => ({
          ticket: o.ticket,
          symbol: o.symbol,
          type: o.type,
          volumeInitial: o.volume_initial,
          volumeCurrent: o.volume_current,
          priceOpen: o.open_price,
          sl: o.sl,
          tp: o.tp,
          magic: o.magic,
          comment: o.comment,
          time: o.time_setup,
        })),
        closedDeals: closedDeals.map((deal) => ({
          ticket: deal.ticket,
          symbol: deal.symbol,
          type: deal.type,
          entry: deal.entry,
          volume: deal.volume,
          price: deal.price,
          profit: deal.profit,
          swap: deal.swap,
          commission: deal.commission,
          net: deal.profit + deal.swap + deal.commission,
          magic: deal.magic,
          comment: deal.comment,
          time: deal.time,
        })),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: `MT5 bridge error: ${msg}` }, 502);
    }
  }

  return c.json({ error: 'Unknown platform' }, 400);
});

// ── POST /:id/close-position — close a single MT5 position ─────────────────

accounts.post('/:id/close-position', async (c) => {
  const id = c.req.param('id');
  const { ticket, unitsToDeduct } = await c.req.json<{ ticket: number; unitsToDeduct?: number }>();
  if (!ticket) return c.json({ error: 'ticket required' }, 400);

  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);
  const account = toEntry(id, section[id]);

  if (account.platform === 'etoro') {
    const creds = account.credentials;
    if (!creds.apiKey || !creds.userKey) {
      return c.json({ error: 'Missing API Key or User Key' }, 400);
    }

    const headers = buildEtoroHeaders(creds);
    const resolved = await detectEtoroEnvironmentAndPnl(headers);
    const env = (account.environment === 'demo' || account.environment === 'real')
      ? account.environment as EtoroEnvironment
      : resolved?.env;

    if (!env || !resolved) {
      return c.json({ error: 'Could not detect eToro environment' }, 502);
    }

    if (await detectEtoroReadonly(headers)) {
      return c.json({ error: 'eToro account is read-only' }, 403);
    }

    try {
      const target = findEtoroPositionTarget(resolved.pnlData, ticket);
      if (!target) {
        return c.json({ error: `eToro position ${ticket} not found in the live portfolio` }, 404);
      }

      const requestedUnits = unitsToDeduct;
      const fullClose = isEtoroFullClose(target.units, requestedUnits);
      if (!fullClose && (requestedUnits == null || !Number.isFinite(requestedUnits) || requestedUnits <= 0)) {
        return c.json({ error: `Could not resolve units for eToro position ${ticket}` }, 502);
      }

      const result = await closeEtoroPosition(
        headers,
        env,
        target.positionId,
        target.instrumentId,
        fullClose ? undefined : requestedUnits,
      );
      if (!fullClose) {
        return c.json({ ok: true, result, closed: false });
      }

      const closed = await waitForEtoroPositionToDisappear(headers, env, target.positionId);

      if (!closed) {
        return c.json({
          ok: true,
          status: 'pending',
          result,
          closed: false,
          closeOrderId: extractEtoroCloseOrderId(result),
        });
      }

      return c.json({ ok: true, status: 'closed', result, closed: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: msg }, 500);
    }
  }

  const tm = getTerminalManager();
  const instance = tm.getInstance(id);
  if (!instance || (instance.status !== 'running' && instance.status !== 'unhealthy')) {
    return c.json({ error: 'Terminal not running' }, 503);
  }

  try {
    const result = await bridgePost<{ ok: boolean; failed?: number; code?: number }>(
      instance, '/api/close-position', { ticket },
    );
    return c.json(result);
  } catch (err: unknown) {
    return c.json({ error: String(err) }, 500);
  }
});

// ── POST /:id/close-all — close all open MT5 positions ──────────────────────

accounts.post('/:id/close-all', async (c) => {
  const id = c.req.param('id');

  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);
  const account = toEntry(id, section[id]);

  if (account.platform === 'etoro') {
    const creds = account.credentials;
    if (!creds.apiKey || !creds.userKey) {
      return c.json({ error: 'Missing API Key or User Key' }, 400);
    }

    const headers = buildEtoroHeaders(creds);
    const resolved = await detectEtoroEnvironmentAndPnl(headers);
    if (!resolved) {
      return c.json({ error: 'Could not fetch eToro portfolio' }, 502);
    }

    if (await detectEtoroReadonly(headers)) {
      return c.json({ error: 'eToro account is read-only' }, 403);
    }

    const targets = extractEtoroPositionTargets(resolved.pnlData);
    let failed = 0;
    const submitted: Array<{ positionId: number; instrumentId: number; closeOrderId?: number }> = [];
    const failures: Array<{ positionId: number; instrumentId: number; error: string }> = [];
    for (const target of targets) {
      try {
        const result = await closeEtoroPosition(headers, resolved.env, target.positionId, target.instrumentId);
        submitted.push({
          positionId: target.positionId,
          instrumentId: target.instrumentId,
          closeOrderId: extractEtoroCloseOrderId(result),
        });
      } catch (err: unknown) {
        failed++;
        failures.push({
          positionId: target.positionId,
          instrumentId: target.instrumentId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const remaining = submitted.length > 0
      ? await waitForEtoroPositionsToDisappear(headers, resolved.env, submitted.map((item) => item.positionId))
      : new Set<number>();

    const pendingPositions = submitted.filter((item) => remaining.has(item.positionId));
    const closed = submitted.length - pendingPositions.length;

    return c.json({
      ok: failed === 0,
      failed,
      closed,
      pending: pendingPositions.length,
      failures,
      pendingPositions,
    });
  }

  const tm = getTerminalManager();
  const instance = tm.getInstance(id);
  if (!instance || (instance.status !== 'running' && instance.status !== 'unhealthy')) {
    return c.json({ error: 'Terminal not running' }, 503);
  }

  try {
    const result = await bridgePost<{ ok: boolean; failed?: number }>(instance, '/api/close-all', {});
    return c.json(result);
  } catch (err: unknown) {
    return c.json({ error: String(err) }, 500);
  }
});

accounts.post('/:id/cancel-order', async (c) => {
  const id = c.req.param('id');
  const { orderId } = await c.req.json<{ orderId: number }>();
  if (!orderId) return c.json({ error: 'orderId required' }, 400);

  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);
  const account = toEntry(id, section[id]);

  if (account.platform !== 'etoro') {
    return c.json({ error: 'Order cancellation currently supported for eToro only' }, 400);
  }

  const creds = account.credentials;
  if (!creds.apiKey || !creds.userKey) {
    return c.json({ error: 'Missing API Key or User Key' }, 400);
  }

  const headers = buildEtoroHeaders(creds);
  const env = (account.environment === 'demo' || account.environment === 'real')
    ? account.environment as EtoroEnvironment
    : (await detectEtoroEnvironmentAndPnl(headers))?.env;
  if (!env) {
    return c.json({ error: 'Could not detect eToro environment' }, 502);
  }
  if (await detectEtoroReadonly(headers)) {
    return c.json({ error: 'eToro account is read-only' }, 403);
  }

  try {
    await cancelEtoroOrder(headers, env, orderId);
    return c.json({ ok: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return c.json({ error: msg }, 500);
  }
});

accounts.get('/:id/closed-trades', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (account.platform !== 'etoro') {
    return c.json({ error: 'Closed trades endpoint currently supported for eToro only' }, 400);
  }

  const creds = account.credentials;
  if (!creds.apiKey || !creds.userKey) {
    return c.json({ error: 'Missing API Key or User Key' }, 400);
  }

  try {
    const headers = buildEtoroHeaders(creds);
    const [history, imap] = await Promise.all([
      fetchEtoroTradeHistory(headers),
      getInstrumentMap(headers),
    ]);
    return c.json({ platform: 'etoro', trades: normalizeEtoroClosedTrades(history, imap), available: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('InsufficientPermissions')) {
      return c.json({
        platform: 'etoro',
        trades: [],
        available: false,
        note: 'History is not available for this eToro token. The API returns InsufficientPermissions for this account.',
      });
    }
    return c.json({ error: `eToro trade history error: ${msg}` }, 502);
  }
});

// ── GET /:id/report — computed account snapshot report ──────────────────────

interface ReportPosition {
  instrumentID: number;
  symbolFull: string;
  isBuy: boolean;
  amount: number;
  units: number;
  leverage: number;
  openRate: number;
  pnl: number;
  pnlPct: number;
  fees: number;
  hasSL: boolean;
  slDistance: number;
  maxLoss: number;
  openDateTime: string;
}

interface EtoroAccountReport {
  generatedAt: string;
  environment: string;
  account: { id: string; label: string; platform: string };
  summary: {
    equity: number;
    availableCash: number;
    totalInvested: number;
    unrealizedPnl: number;
    totalFees: number;
    positionCount: number;
  };
  exposure: { symbol: string; invested: number; pnl: number; positions: number; units: number; weightPct: number }[];
  sideDistribution: {
    long: { amount: number; pct: number; count: number };
    short: { amount: number; pct: number; count: number };
  };
  risk: { positionsWithoutSL: number; totalMaxLoss: number; maxLossPctOfEquity: number };
  topWinners: ReportPosition[];
  topLosers: ReportPosition[];
  positions: ReportPosition[];
  pendingOrders: Record<string, unknown>[];
  history?: EtoroClosedTrade[];
  historyAvailable?: boolean;
  historyNote?: string;
}

interface BuildEtoroReportOptions {
  includeHistory?: boolean;
  maxHistoryItems?: number;
}

/** Builds the eToro account report. Throws on hard failures. */
async function buildEtoroAccountReport(
  id: string,
  account: { label: string; platform: string; credentials: Record<string, string> },
  options: BuildEtoroReportOptions = {},
): Promise<EtoroAccountReport> {
  const creds = account.credentials;
  if (!creds.apiKey || !creds.userKey) {
    throw new Error('Missing API Key or User Key');
  }

  const headers = {
    'x-request-id': randomUUID(),
    'x-api-key': creds.apiKey,
    'x-user-key': creds.userKey,
  };

  // Fetch PnL data
  const [pnlDemo, pnlReal] = await Promise.allSettled([
    fetch('https://public-api.etoro.com/api/v1/trading/info/demo/pnl', {
      headers: { ...headers, 'x-request-id': randomUUID() },
      signal: AbortSignal.timeout(15_000),
    }),
    fetch('https://public-api.etoro.com/api/v1/trading/info/real/pnl', {
      headers: { ...headers, 'x-request-id': randomUUID() },
      signal: AbortSignal.timeout(15_000),
    }),
  ]);

  let pnlData: Record<string, unknown> | null = null;
  let pnlEnv = '';
  for (const [env, result] of [['demo', pnlDemo], ['real', pnlReal]] as const) {
    if (result.status === 'fulfilled' && result.value.ok) {
      pnlData = (await result.value.json()) as Record<string, unknown>;
      pnlEnv = env;
      break;
    }
  }
  if (!pnlData) throw new Error('Could not fetch PnL data from eToro');

  const cp = pnlData.clientPortfolio as Record<string, unknown>;
  if (!cp) throw new Error('No portfolio data');

  // Enrich instruments
  const imap = await getInstrumentMap(headers);
  const rawPositions = (cp.positions as Array<Record<string, unknown>>) ?? [];
  enrichPositions(rawPositions, imap);

  // Also include mirror positions
  for (const m of (cp.mirrors as Array<Record<string, unknown>>) ?? []) {
    const mirrorPos = (m.positions as Array<Record<string, unknown>>) ?? [];
    enrichPositions(mirrorPos, imap);
    rawPositions.push(...mirrorPos);
  }

  // Build normalized positions
  const positions: ReportPosition[] = rawPositions.map((p) => {
    const amount = (p.amount as number) ?? 0;
    const pnl = ((p.unrealizedPnL as Record<string, number>)?.pnL) ?? 0;
    const openRate = (p.openRate as number) ?? 0;
    const isBuy = p.isBuy as boolean;
    const sl = (p.stopLossRate as number) ?? 0;
    const noSL = p.isNoStopLoss as boolean;
    const hasSL = !noSL && sl > 0;
    const units = (p.units as number) ?? 0;
    const slDistance = hasSL ? Math.abs(openRate - sl) : 0;
    const maxLoss = hasSL ? slDistance * units : amount;
    return {
      instrumentID: (p.instrumentID as number) ?? 0,
      symbolFull: (p.symbolFull as string) || (p.instrumentDisplayName as string) || `#${p.instrumentID}`,
      isBuy,
      amount,
      units,
      leverage: (p.leverage as number) ?? 1,
      openRate,
      pnl,
      pnlPct: amount ? (pnl / amount) * 100 : 0,
      fees: ((p.totalFees as number) ?? 0) + ((p.totalExternalFees as number) ?? 0),
      hasSL,
      slDistance,
      maxLoss,
      openDateTime: (p.openDateTime as string) ?? '',
    };
  });

  // Pending orders snapshot (raw eToro shape, kept for completeness)
  const pendingOrdersRaw: Record<string, unknown>[] = [];
  for (const o of (cp.ordersForOpen as Array<Record<string, unknown>>) ?? []) {
    if (((o.mirrorID as number) ?? 0) === 0) pendingOrdersRaw.push(o);
  }
  for (const o of (cp.orders as Array<Record<string, unknown>>) ?? []) {
    pendingOrdersRaw.push(o);
  }

  const credit = (cp.credit as number) ?? 0;
  let pendingAmount = 0;
  for (const o of pendingOrdersRaw) pendingAmount += (o.amount as number) ?? 0;

  const availableCash = credit - pendingAmount;
  const totalInvested = positions.reduce((s, p) => s + p.amount, 0);
  const unrealizedPnl = positions.reduce((s, p) => s + p.pnl, 0);
  const equity = availableCash + totalInvested + unrealizedPnl;
  const totalFees = positions.reduce((s, p) => s + p.fees, 0);

  // Exposure breakdown by symbol
  const bySymbol = new Map<string, { amount: number; pnl: number; count: number; units: number }>();
  for (const p of positions) {
    const key = p.symbolFull;
    const cur = bySymbol.get(key) ?? { amount: 0, pnl: 0, count: 0, units: 0 };
    cur.amount += p.amount;
    cur.pnl += p.pnl;
    cur.count += 1;
    cur.units += p.units;
    bySymbol.set(key, cur);
  }
  const exposure = [...bySymbol.entries()]
    .map(([symbol, d]) => ({
      symbol,
      invested: d.amount,
      pnl: d.pnl,
      positions: d.count,
      units: d.units,
      weightPct: totalInvested ? (d.amount / totalInvested) * 100 : 0,
    }))
    .sort((a, b) => b.invested - a.invested);

  const longAmount = positions.filter(p => p.isBuy).reduce((s, p) => s + p.amount, 0);
  const shortAmount = positions.filter(p => !p.isBuy).reduce((s, p) => s + p.amount, 0);

  const withoutSL = positions.filter(p => !p.hasSL).length;
  const totalMaxLoss = positions.reduce((s, p) => s + p.maxLoss, 0);

  const sorted = [...positions].sort((a, b) => b.pnl - a.pnl);
  const topWinners = sorted.slice(0, 5).filter(p => p.pnl > 0);
  const topLosers = sorted.slice(-5).filter(p => p.pnl < 0).reverse();

  const report: EtoroAccountReport = {
    generatedAt: new Date().toISOString(),
    environment: pnlEnv,
    account: { id, label: account.label, platform: account.platform },
    summary: {
      equity,
      availableCash,
      totalInvested,
      unrealizedPnl,
      totalFees,
      positionCount: positions.length,
    },
    exposure,
    sideDistribution: {
      long: { amount: longAmount, pct: totalInvested ? (longAmount / totalInvested) * 100 : 0, count: positions.filter(p => p.isBuy).length },
      short: { amount: shortAmount, pct: totalInvested ? (shortAmount / totalInvested) * 100 : 0, count: positions.filter(p => !p.isBuy).length },
    },
    risk: {
      positionsWithoutSL: withoutSL,
      totalMaxLoss,
      maxLossPctOfEquity: equity ? (totalMaxLoss / equity) * 100 : 0,
    },
    topWinners,
    topLosers,
    positions,
    pendingOrders: pendingOrdersRaw,
  };

  // Optional: include closed-trade history
  if (options.includeHistory) {
    try {
      const historyRaw = await fetchEtoroTradeHistory(headers);
      const trades = normalizeEtoroClosedTrades(historyRaw, imap);
      const max = options.maxHistoryItems ?? 100;
      report.history = trades.slice(0, max);
      report.historyAvailable = true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      report.history = [];
      report.historyAvailable = false;
      if (msg.includes('InsufficientPermissions')) {
        report.historyNote = 'History is not available for this eToro token.';
      } else {
        report.historyNote = msg;
      }
    }
  }

  return report;
}

accounts.get('/:id/report', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);

  if (account.platform !== 'etoro') {
    return c.json({ error: 'Reports only supported for eToro accounts' }, 400);
  }

  try {
    const report = await buildEtoroAccountReport(id, account);
    return c.json(report);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'Missing API Key or User Key') return c.json({ error: msg }, 400);
    return c.json({ error: `Report generation failed: ${msg}` }, 502);
  }
});

// ── MT5 account report builder (mirrors EtoroAccountReport shape) ─────────────

interface BuildMt5ReportOptions {
  includeHistory?: boolean;
  maxHistoryItems?: number;
  /** Number of days back to fetch closed deals when `includeHistory` is true. */
  historyDays?: number;
}

interface Mt5AccountInfoSnapshot {
  login: number;
  name?: string;
  server: string;
  currency: string;
  leverage: number;
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  marginLevel: number;
  profit: number;
  tradeAllowed: boolean;
}

interface Mt5AccountReport extends EtoroAccountReport {
  history?: EtoroClosedTrade[];
  accountInfo?: Mt5AccountInfoSnapshot;
}

/** Build a snapshot report for an MT5 account. Throws on bridge failures. */
async function buildMt5AccountReport(
  id: string,
  account: AccountEntry,
  options: BuildMt5ReportOptions = {},
): Promise<Mt5AccountReport> {
  const creds = account.credentials;
  if (!creds.login || !creds.server) {
    throw new Error('Missing MT5 credentials (login, server)');
  }

  const connectResult = await autoConnect(id, parseInt(creds.login, 10), creds.server, creds.password);
  if (!connectResult.ok) {
    throw new Error(connectResult.detail || 'MT5 auto-connect failed');
  }

  const tm = getTerminalManager();
  const instance = tm.getInstance(id);
  if (!instance || (instance.status !== 'running' && instance.status !== 'unhealthy')) {
    throw new Error('Terminal not running after auto-connect.');
  }

  const historyDays = Math.max(1, Math.min(365 * 5, options.historyDays ?? 30));
  const historyFrom = Math.floor(Date.now() / 1000) - historyDays * 24 * 60 * 60;

  const [accountInfo, positions, orders] = await Promise.all([
    bridgeCall<AccountInfoResponse>(instance, '/api/account-info'),
    bridgeCall<PositionResponse[]>(instance, '/api/positions'),
    bridgeCall<OrderResponse[]>(instance, '/api/orders'),
  ]);

  const detectedEnv = /demo/i.test(accountInfo.server ?? creds.server) ? 'demo' : 'real';
  const equity = accountInfo.equity;
  const availableCash = accountInfo.free_margin;

  const reportPositions: ReportPosition[] = (positions ?? []).map((p) => {
    const isBuy = p.type === 'buy';
    const notional = p.volume * p.open_price;
    const hasSL = !!p.sl && p.sl > 0;
    const slDistance = hasSL ? Math.abs(p.open_price - p.sl) : 0;
    // Approximate max loss: volume × |open_price - sl|. For non-FX symbols this
    // ignores contract_size / tick_value, but it's a useful first-order estimate.
    const maxLoss = hasSL ? p.volume * slDistance : 0;
    const pnlPct = notional > 0 ? (p.profit / notional) * 100 : 0;
    return {
      instrumentID: 0,
      symbolFull: p.symbol,
      isBuy,
      amount: notional,
      units: p.volume,
      leverage: accountInfo.leverage || 1,
      openRate: p.open_price,
      pnl: p.profit,
      pnlPct,
      fees: p.swap,
      hasSL,
      slDistance,
      maxLoss,
      openDateTime: new Date(p.open_time * 1000).toISOString(),
    };
  });

  const totalInvested = reportPositions.reduce((acc, p) => acc + p.amount, 0);
  const unrealizedPnl = reportPositions.reduce((acc, p) => acc + p.pnl, 0);
  const totalFees = reportPositions.reduce((acc, p) => acc + p.fees, 0);
  const longAmount = reportPositions.filter((p) => p.isBuy).reduce((acc, p) => acc + p.amount, 0);
  const shortAmount = reportPositions.filter((p) => !p.isBuy).reduce((acc, p) => acc + p.amount, 0);
  const withoutSL = reportPositions.filter((p) => !p.hasSL).length;
  const totalMaxLoss = reportPositions.reduce((acc, p) => acc + p.maxLoss, 0);

  // Per-symbol exposure aggregation
  const exposureMap = new Map<string, { invested: number; pnl: number; positions: number; units: number }>();
  for (const p of reportPositions) {
    const key = p.symbolFull;
    const cur = exposureMap.get(key) ?? { invested: 0, pnl: 0, positions: 0, units: 0 };
    cur.invested += p.amount;
    cur.pnl += p.pnl;
    cur.positions += 1;
    cur.units += p.units;
    exposureMap.set(key, cur);
  }
  const exposure = Array.from(exposureMap.entries())
    .map(([symbol, v]) => ({
      symbol,
      invested: v.invested,
      pnl: v.pnl,
      positions: v.positions,
      units: v.units,
      weightPct: totalInvested > 0 ? (v.invested / totalInvested) * 100 : 0,
    }))
    .sort((a, b) => b.invested - a.invested);

  const sortedByPnl = [...reportPositions].sort((a, b) => b.pnl - a.pnl);
  const topWinners = sortedByPnl.slice(0, 5);
  const topLosers = sortedByPnl.slice(-5).reverse();

  const pendingOrdersRaw: Record<string, unknown>[] = (orders ?? []).map((o) => ({
    ticket: o.ticket,
    symbolFull: o.symbol,
    instrumentID: 0,
    amount: o.volume_current * o.open_price,
    executionRate: o.open_price,
    type: o.type,
    sl: o.sl,
    tp: o.tp,
    magic: o.magic,
    comment: o.comment,
    timeSetup: o.time_setup,
  }));

  const report: Mt5AccountReport = {
    generatedAt: new Date().toISOString(),
    environment: detectedEnv,
    account: { id, label: account.label, platform: account.platform },
    summary: {
      equity,
      availableCash,
      totalInvested,
      unrealizedPnl,
      totalFees,
      positionCount: reportPositions.length,
    },
    exposure,
    sideDistribution: {
      long: { amount: longAmount, pct: totalInvested ? (longAmount / totalInvested) * 100 : 0, count: reportPositions.filter((p) => p.isBuy).length },
      short: { amount: shortAmount, pct: totalInvested ? (shortAmount / totalInvested) * 100 : 0, count: reportPositions.filter((p) => !p.isBuy).length },
    },
    risk: {
      positionsWithoutSL: withoutSL,
      totalMaxLoss,
      maxLossPctOfEquity: equity ? (totalMaxLoss / equity) * 100 : 0,
    },
    topWinners,
    topLosers,
    positions: reportPositions,
    pendingOrders: pendingOrdersRaw,
    accountInfo: {
      login: accountInfo.login,
      name: accountInfo.name,
      server: accountInfo.server ?? creds.server,
      currency: accountInfo.currency,
      leverage: accountInfo.leverage,
      balance: accountInfo.balance,
      equity: accountInfo.equity,
      margin: accountInfo.margin,
      freeMargin: accountInfo.free_margin,
      marginLevel: accountInfo.margin_level,
      profit: accountInfo.profit,
      tradeAllowed: accountInfo.trade_allowed,
    },
  };

  if (options.includeHistory) {
    try {
      const deals = await bridgeCall<Mt5DealHistoryResponse[]>(
        instance,
        `/api/history/deals?from=${historyFrom}`,
      );
      const max = Math.max(1, options.maxHistoryItems ?? 100);
      const closed = (deals ?? [])
        .filter((d) => d.entry === 'out' || d.entry === 'inout')
        .sort((l, r) => r.time - l.time)
        .slice(0, max);

      // Map MT5 deals into the EtoroClosedTrade shape consumed by the report viewer.
      const history = closed.map((d) => ({
        positionId: d.ticket,
        instrumentId: 0,
        symbolFull: d.symbol,
        isBuy: d.type === 'buy',
        leverage: accountInfo.leverage || 1,
        units: d.volume,
        initialInvestment: d.volume * d.price,
        netProfit: d.profit + d.swap + d.commission,
        openDateTime: '',
        closeDateTime: new Date(d.time * 1000).toISOString(),
        closeReason: d.entry,
      })) as unknown as EtoroClosedTrade[];

      report.history = history;
      report.historyAvailable = true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      report.history = [];
      report.historyAvailable = false;
      report.historyNote = msg;
    }
  }

  return report;
}

// ── POST /:id/report/save — persist report under logs/<platform>/account/<id> ─

interface SaveReportRequest {
  name?: string;
  includeHistory?: boolean;
  maxHistoryItems?: number;
  /** MT5 only: number of days back to scan for closed deals. */
  historyDays?: number;
}

/** Convert ISO timestamp to a filesystem-safe report ID prefix. */
function reportTimestampPrefix(iso: string): string {
  // 2026-04-21T15:45:00.000Z -> 2026-04-21_154500
  const m = iso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return iso.replace(/[^0-9a-zA-Z]/g, '_');
  return `${m[1]}_${m[2]}${m[3]}${m[4]}`;
}

function logsBaseDir(): string {
  const s = getSettings();
  const base = (s.arpaboxConfig as Record<string, Record<string, string>>).logs?.base_dir ?? 'logs';
  return resolve(s.workspaceRoot, base);
}

accounts.post('/:id/report/save', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (account.platform !== 'etoro' && account.platform !== 'mt5') {
    return c.json({ error: `Reports not supported for platform: ${account.platform}` }, 400);
  }

  let body: SaveReportRequest = {};
  try { body = await c.req.json<SaveReportRequest>(); } catch { /* allow empty body */ }

  try {
    const report = account.platform === 'mt5'
      ? await buildMt5AccountReport(id, account, {
          includeHistory: body.includeHistory ?? false,
          maxHistoryItems: body.maxHistoryItems ?? 100,
          historyDays: body.historyDays ?? 30,
        })
      : await buildEtoroAccountReport(id, account, {
          includeHistory: body.includeHistory ?? false,
          maxHistoryItems: body.maxHistoryItems ?? 100,
        });

    const platform = account.platform;
    const env = report.environment || 'demo';
    const prefix = reportTimestampPrefix(report.generatedAt);
    const reportId = `${prefix}_${env}_${id}`;
    const dir = resolve(logsBaseDir(), platform, 'account', reportId);
    mkdirSync(dir, { recursive: true });

    const manifest = {
      kind: 'account-report',
      schema_version: 1,
      platform,
      environment: env,
      account_id: id,
      account_label: account.label,
      generated_at: report.generatedAt,
      name: body.name?.trim() || `${prefix.replace('_', ' ')} ${account.label || id}`,
      history_included: !!body.includeHistory,
      history_available: report.historyAvailable ?? null,
      history_note: report.historyNote ?? null,
      source: 'api/accounts/:id/report',
    };

    writeFileSync(resolve(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
    writeFileSync(resolve(dir, 'summary.json'), JSON.stringify({
      ...report.summary,
      positions_without_sl: report.risk.positionsWithoutSL,
      total_max_loss: report.risk.totalMaxLoss,
      max_loss_pct_of_equity: report.risk.maxLossPctOfEquity,
      history_entries: report.history?.length ?? 0,
    }, null, 2), 'utf-8');
    writeFileSync(resolve(dir, 'positions.json'), JSON.stringify(report.positions, null, 2), 'utf-8');
    writeFileSync(resolve(dir, 'pending-orders.json'), JSON.stringify(report.pendingOrders, null, 2), 'utf-8');
    if (report.history) {
      writeFileSync(resolve(dir, 'history.json'), JSON.stringify(report.history, null, 2), 'utf-8');
    }
    writeFileSync(resolve(dir, 'raw-report.json'), JSON.stringify(report, null, 2), 'utf-8');

    return c.json({
      ok: true,
      kind: 'account-report',
      platform,
      id: reportId,
      path: `${platform}/account/${reportId}`,
      generatedAt: report.generatedAt,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'Missing API Key or User Key') return c.json({ error: msg }, 400);
    return c.json({ error: `Report save failed: ${msg}` }, 502);
  }
});

export default accounts;
