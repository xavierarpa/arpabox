/**
 * MT5 Bridge client — calls the Python micro-service via HTTP.
 *
 * The Python service wraps the MetaTrader5 SDK (COM/RPC to local terminal)
 * and exposes REST endpoints. Default: http://localhost:8510
 */
import type { Candle } from '@arpabox/core';
export interface MT5TradeRequest {
    action: string;
    symbol: string;
    volume: number;
    type: string;
    price?: number;
    sl?: number;
    tp?: number;
    magic?: number;
    comment?: string;
    deviation?: number;
}
export interface MT5OrderResult {
    retcode: number;
    deal: number;
    order: number;
    volume: number;
    price: number;
    comment: string;
}
export interface MT5Position {
    ticket: number;
    symbol: string;
    type: number;
    volume: number;
    priceOpen: number;
    sl: number;
    tp: number;
    priceCurrent: number;
    profit: number;
    magic: number;
    comment: string;
}
export interface MT5AccountInfo {
    login: number;
    balance: number;
    equity: number;
    margin: number;
    marginFree: number;
    currency: string;
    server: string;
}
export interface MT5Tick {
    bid: number;
    ask: number;
    last: number;
    time: number;
}
export declare class MT5BridgeClient {
    private baseUrl;
    constructor(baseUrl?: string);
    private call;
    initialize(): Promise<void>;
    login(account: number, password: string, server: string): Promise<void>;
    close(): Promise<void>;
    getCandles(symbol: string, timeframe: string, count: number): Promise<Candle[]>;
    getSymbolInfo(symbol: string): Promise<Record<string, unknown>>;
    getTick(symbol: string): Promise<MT5Tick>;
    orderSend(request: MT5TradeRequest): Promise<MT5OrderResult>;
    positionsGet(symbol?: string): Promise<MT5Position[]>;
    ordersGet(symbol?: string): Promise<Record<string, unknown>[]>;
    closePosition(ticket: number, symbol: string, type: number, volume: number): Promise<MT5OrderResult>;
    modifySl(ticket: number, symbol: string, sl: number): Promise<MT5OrderResult>;
    cancelOrder(ticket: number): Promise<MT5OrderResult>;
    getAccountInfo(): Promise<MT5AccountInfo>;
}
//# sourceMappingURL=mt5-bridge.d.ts.map