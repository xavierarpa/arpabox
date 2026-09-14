import { describe, expect, it } from 'vitest';
import { deriveTrade } from './trade-derive.util';
import type { BacktestTrade } from '../models/backtest.models';

const trade: BacktestTrade = {
  dir: 'LONG', entry: 100, exit: 110, symbol: 'TEST', reason: 'Partial close',
  t_in: '2026-01-01T10:00:00Z', t_out: '2026-01-01T11:00:00Z',
  sl: [{ t: '2026-01-01T10:00:00Z', p: 95 }], tp: [],
};

describe('reported trade metrics', () => {
  it('preserves recorded net P&L and actual partial quantity instead of risk-sizing them again', () => {
    const result = deriveTrade({ ...trade, pnl: 199, qty: 2, point_value: 10, commission: 1, risk_amount: 100 }, 50_000, []);
    expect(result.pnl).toBe(199);
    expect(result.lot_size).toBe(2);
    expect(result.r_multiple).toBe(1.99);
    expect(result.pnl_source).toBe('reported');
    expect(result.quantity_source).toBe('reported');
  });

  it('preserves an explicitly reported zero P&L', () => {
    expect(deriveTrade({ ...trade, pnl: 0, qty: 0.5 }, 10_000, []).pnl).toBe(0);
  });

  it('labels legacy reconstructions as estimates', () => {
    const result = deriveTrade(trade, 10_000, []);
    expect(result.pnl).toBe(200);
    expect(result.lot_size).toBe(20);
    expect(result.pnl_source).toBe('estimated');
    expect(result.quantity_source).toBe('estimated');
  });

  it('reports stop distance in price units rather than assuming Forex pips', () => {
    expect(deriveTrade(trade, 10_000, []).risk_price).toBe(5);
  });

  it('does not invent a stop at zero when no stop was recorded', () => {
    const result = deriveTrade({ ...trade, sl: [], pnl: 20, qty: 2 }, 10_000, []);
    expect(result.risk_price).toBe(0);
    expect(result.pnl).toBe(20);
  });
});
