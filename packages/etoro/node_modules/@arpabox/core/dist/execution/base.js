/**
 * Abstract base classes for order & position management.
 *
 * Platforms subclass these and override the API-specific methods.
 * All logging and common logic live here so it's written once.
 */
import { Trend } from '../strategy/trend.js';
import { BoxPhase } from '../strategy/types.js';
// ---------------------------------------------------------------------------
// OrderManager base
// ---------------------------------------------------------------------------
export class OrderManagerBase {
    logger;
    pending = new Map();
    constructor(logger) {
        this.logger = logger;
    }
    // -- shared logic --
    async placeMarketOrder(signal, symbol, lot, extras) {
        const ts = new Date().toISOString();
        try {
            const oid = await this.sendMarketOrder(signal, symbol, lot, extras);
            this.logger.order({
                ts, instrument: symbol, action: 'PLACED', orderType: 'MARKET',
                price: signal.entryPrice, lot, orderId: oid != null ? String(oid) : undefined,
                details: {},
            });
            return oid;
        }
        catch (err) {
            this.logger.order({
                ts, instrument: symbol, action: 'REJECTED', orderType: 'MARKET',
                price: signal.entryPrice, lot,
                details: { error: String(err) },
            });
            return null;
        }
    }
    async placeLimitOrders(orders, symbol, extras) {
        const ids = [];
        for (const fo of orders) {
            const ts = new Date().toISOString();
            const isBuy = fo.orderType === 'BUY_LIMIT';
            try {
                const oid = await this.sendLimitOrder(fo, symbol, extras);
                if (oid != null) {
                    this.pending.set(oid, {
                        orderId: oid,
                        symbol,
                        direction: isBuy ? Trend.BULLISH : Trend.BEARISH,
                        entryPrice: fo.level,
                        slPrice: fo.sl,
                        lot: fo.lot,
                        placedAt: ts,
                        extras: extras ?? {},
                    });
                    this.logger.order({
                        ts, instrument: symbol, action: 'PLACED', orderType: fo.orderType,
                        price: fo.level, lot: fo.lot, orderId: String(oid), details: {},
                    });
                    ids.push(oid);
                }
            }
            catch (err) {
                this.logger.order({
                    ts, instrument: symbol, action: 'REJECTED', orderType: fo.orderType,
                    price: fo.level, lot: fo.lot,
                    details: { error: String(err) },
                });
            }
        }
        return ids;
    }
    async cancelAllPending(symbol) {
        const toRemove = [];
        for (const [oid, po] of this.pending) {
            if (po.symbol !== symbol)
                continue;
            try {
                await this.cancelOrder(oid, symbol, po.extras);
                this.logger.order({
                    ts: new Date().toISOString(), instrument: symbol, action: 'CANCELLED',
                    orderType: 'LIMIT', price: po.entryPrice, lot: po.lot, orderId: String(oid),
                    details: {},
                });
            }
            catch {
                // best effort
            }
            toRemove.push(oid);
        }
        for (const oid of toRemove)
            this.pending.delete(oid);
    }
}
// ---------------------------------------------------------------------------
// PositionManager base
// ---------------------------------------------------------------------------
export class PositionManagerBase {
    logger;
    positions = new Map();
    constructor(logger) {
        this.logger = logger;
    }
    track(pos) {
        this.positions.set(pos.positionId, pos);
    }
    // -- shared logic --
    async moveToBreakeven(pos, currentPrice) {
        if (pos.atBreakeven)
            return;
        let shouldMove = false;
        if (pos.direction === Trend.BULLISH && currentPrice > pos.entryPrice && pos.currentSl < pos.entryPrice) {
            shouldMove = true;
        }
        else if (pos.direction === Trend.BEARISH && currentPrice < pos.entryPrice && pos.currentSl > pos.entryPrice) {
            shouldMove = true;
        }
        if (shouldMove) {
            const oldSl = pos.currentSl;
            try {
                await this.modifySl(pos, pos.entryPrice);
                pos.currentSl = pos.entryPrice;
                pos.atBreakeven = true;
                this.logger.position({
                    ts: new Date().toISOString(), instrument: pos.symbol,
                    action: 'BREAKEVEN', entryPrice: pos.entryPrice,
                    currentSl: oldSl, newSl: pos.entryPrice,
                });
            }
            catch (err) {
                console.warn(`Failed to move SL to breakeven for ${pos.symbol}: ${err}`);
            }
        }
    }
    async trailSlWithBox(pos, box) {
        if (box.phase !== BoxPhase.CONFIRMED)
            return;
        let newSl = null;
        if (pos.direction === Trend.BULLISH && box.bottom > pos.currentSl) {
            newSl = box.bottom;
        }
        else if (pos.direction === Trend.BEARISH && box.top < pos.currentSl) {
            newSl = box.top;
        }
        if (newSl !== null) {
            const oldSl = pos.currentSl;
            try {
                await this.modifySl(pos, newSl);
                pos.currentSl = newSl;
                this.logger.position({
                    ts: new Date().toISOString(), instrument: pos.symbol,
                    action: 'TRAILING', entryPrice: pos.entryPrice,
                    currentSl: oldSl, newSl,
                });
            }
            catch (err) {
                console.warn(`Failed to trail SL for ${pos.symbol}: ${err}`);
            }
        }
    }
    async closePosition(pos, reason) {
        const exitPrice = await this.getExitPrice(pos);
        try {
            await this.closePos(pos);
        }
        catch {
            // best effort
        }
        const pnlFactor = pos.direction === Trend.BULLISH ? 1 : -1;
        const pnl = Math.round((exitPrice - pos.entryPrice) * pnlFactor * pos.lot * 100) / 100;
        this.logger.position({
            ts: new Date().toISOString(), instrument: pos.symbol,
            action: 'CLOSED', entryPrice: pos.entryPrice,
            currentSl: pos.currentSl, pnl, exitReason: reason,
        });
        this.positions.delete(pos.positionId);
    }
    async closeAll(reason = 'Agent shutdown') {
        for (const pos of [...this.positions.values()]) {
            await this.closePosition(pos, reason);
        }
    }
}
//# sourceMappingURL=base.js.map