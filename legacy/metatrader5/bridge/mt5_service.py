"""MT5 Bridge — micro-service that wraps the MetaTrader5 Python SDK.

Runs as a standalone FastAPI server so the Node.js TS codebase can call
MT5 functions via HTTP. Default port: 8510.

Usage:
    pip install fastapi uvicorn MetaTrader5 numpy
    python mt5_service.py
    # or: uvicorn mt5_service:app --port 8510
"""

from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from mt5_client import MT5Client

# ---------------------------------------------------------------------------
# Globals
# ---------------------------------------------------------------------------

client: MT5Client | None = None


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    global client
    client = MT5Client(
        account=int(os.environ.get("MT5_ACCOUNT", 0)) or None,
        password=os.environ.get("MT5_PASSWORD"),
        server=os.environ.get("MT5_SERVER"),
        path=os.environ.get("MT5_PATH"),
    )
    await client.initialize()
    await client.login()
    yield
    await client.close()


app = FastAPI(title="MT5 Bridge", lifespan=lifespan)


def _client() -> MT5Client:
    if client is None:
        raise HTTPException(503, "MT5 client not initialized")
    return client


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/api/initialize")
async def initialize():
    await _client().initialize()
    return {"ok": True}


class LoginReq(BaseModel):
    account: int
    password: str
    server: str

@app.post("/api/login")
async def login(req: LoginReq):
    c = _client()
    c._account = req.account
    c._password = req.password
    c._server = req.server
    await c.login()
    return {"ok": True}


@app.get("/api/close")
async def close():
    await _client().close()
    return {"ok": True}


class CandlesReq(BaseModel):
    symbol: str
    timeframe: str = "OneDay"
    count: int = 1000

@app.post("/api/candles")
async def candles(req: CandlesReq):
    return await _client().get_candles(req.symbol, req.timeframe, req.count)


class SymbolReq(BaseModel):
    symbol: str

@app.post("/api/symbol-info")
async def symbol_info(req: SymbolReq):
    info = await _client().get_symbol_info(req.symbol)
    if info is None:
        raise HTTPException(404, f"Symbol not found: {req.symbol}")
    return info


@app.post("/api/tick")
async def tick(req: SymbolReq):
    t = await _client().get_tick(req.symbol)
    if t is None:
        raise HTTPException(404, f"No tick for: {req.symbol}")
    return t


class OrderReq(BaseModel):
    action: str
    symbol: str = ""
    volume: float = 0
    type: str = ""
    price: float | None = None
    sl: float | None = None
    tp: float | None = None
    magic: int = 202604
    comment: str = ""
    deviation: int = 20
    position: int | None = None
    order: int | None = None

@app.post("/api/order-send")
async def order_send(req: OrderReq):
    import MetaTrader5 as mt5

    action_map = {
        "TRADE_ACTION_DEAL": mt5.TRADE_ACTION_DEAL,
        "TRADE_ACTION_PENDING": mt5.TRADE_ACTION_PENDING,
        "TRADE_ACTION_SLTP": mt5.TRADE_ACTION_SLTP,
        "TRADE_ACTION_MODIFY": mt5.TRADE_ACTION_MODIFY,
        "TRADE_ACTION_REMOVE": mt5.TRADE_ACTION_REMOVE,
    }
    type_map = {
        "ORDER_TYPE_BUY": mt5.ORDER_TYPE_BUY,
        "ORDER_TYPE_SELL": mt5.ORDER_TYPE_SELL,
        "ORDER_TYPE_BUY_LIMIT": mt5.ORDER_TYPE_BUY_LIMIT,
        "ORDER_TYPE_SELL_LIMIT": mt5.ORDER_TYPE_SELL_LIMIT,
        "ORDER_TYPE_BUY_STOP": mt5.ORDER_TYPE_BUY_STOP,
        "ORDER_TYPE_SELL_STOP": mt5.ORDER_TYPE_SELL_STOP,
    }

    request: dict[str, Any] = {
        "action": action_map.get(req.action, int(req.action)),
        "magic": req.magic,
        "comment": req.comment,
        "deviation": req.deviation,
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": mt5.ORDER_FILLING_IOC,
    }
    if req.symbol:
        request["symbol"] = req.symbol
    if req.volume:
        request["volume"] = req.volume
    if req.type:
        request["type"] = type_map.get(req.type, int(req.type))
    if req.price is not None:
        request["price"] = req.price
    if req.sl is not None:
        request["sl"] = req.sl
    if req.tp is not None:
        request["tp"] = req.tp
    if req.position is not None:
        request["position"] = req.position
    if req.order is not None:
        request["order"] = req.order

    try:
        return await _client().order_send(request)
    except RuntimeError as e:
        raise HTTPException(400, str(e))


class PositionsReq(BaseModel):
    symbol: str | None = None

@app.post("/api/positions")
@app.get("/api/positions")
async def positions(req: PositionsReq | None = None):
    sym = req.symbol if req else None
    return await _client().positions_get(sym)


class OrdersReq(BaseModel):
    symbol: str | None = None

@app.post("/api/orders")
@app.get("/api/orders")
async def orders(req: OrdersReq | None = None):
    sym = req.symbol if req else None
    return await _client().orders_get(sym)


@app.get("/api/account-info")
async def account_info():
    return await _client().get_account_info()


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "mt5-bridge"}


# ---------------------------------------------------------------------------
# Standalone
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("MT5_BRIDGE_PORT", "8510"))
    uvicorn.run(app, host="0.0.0.0", port=port)
