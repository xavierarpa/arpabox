"""Async HTTP client for the eToro Public REST API."""

from __future__ import annotations

import uuid
from typing import Any, Literal

import httpx

from .rate_limiter import RateLimiter

BASE_URL = "https://public-api.etoro.com/api/v1"

# Retry parameters
_MAX_RETRIES = 3
_BACKOFF_BASE = 1.5  # seconds


class EtoroClient:
    """Wraps eToro REST API with auth, rate-limiting and retry logic."""

    def __init__(self, api_key: str, user_key: str):
        self._api_key = api_key
        self._user_key = user_key
        self._read_limiter = RateLimiter(max_requests=60, window_seconds=60)
        self._write_limiter = RateLimiter(max_requests=20, window_seconds=60)
        self._http = httpx.AsyncClient(base_url=BASE_URL, timeout=30.0)

    # -- helpers --------------------------------------------------------

    def _headers(self) -> dict[str, str]:
        return {
            "x-request-id": str(uuid.uuid4()),
            "x-api-key": self._api_key,
            "x-user-key": self._user_key,
        }

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json: Any | None = None,
    ) -> Any:
        limiter = self._read_limiter if method == "GET" else self._write_limiter
        last_exc: Exception | None = None

        for attempt in range(_MAX_RETRIES):
            await limiter.acquire()
            try:
                resp = await self._http.request(
                    method, path, headers=self._headers(), params=params, json=json,
                )
                if resp.status_code == 429:
                    import asyncio, math
                    wait = _BACKOFF_BASE * math.pow(2, attempt)
                    await asyncio.sleep(wait)
                    continue
                resp.raise_for_status()
                return resp.json() if resp.content else None
            except httpx.HTTPStatusError as exc:
                last_exc = exc
                if exc.response.status_code >= 500:
                    import asyncio, math
                    await asyncio.sleep(_BACKOFF_BASE * math.pow(2, attempt))
                    continue
                raise
            except httpx.TransportError as exc:
                last_exc = exc
                import asyncio, math
                await asyncio.sleep(_BACKOFF_BASE * math.pow(2, attempt))
                continue
        raise RuntimeError(f"Request failed after {_MAX_RETRIES} retries") from last_exc

    # -- public API wrappers -------------------------------------------

    # Identity
    async def get_me(self) -> dict:
        return await self._request("GET", "/me")

    # Market Data
    async def search_instrument(self, symbol: str) -> dict:
        return await self._request("GET", "/market-data/search", params={"internalSymbolFull": symbol})

    async def get_instruments(self, instrument_ids: list[int]) -> dict:
        ids = ",".join(str(i) for i in instrument_ids)
        return await self._request("GET", "/market-data/instruments", params={"instrumentIds": ids})

    async def get_rates(self, instrument_ids: list[int]) -> dict:
        ids = ",".join(str(i) for i in instrument_ids)
        return await self._request("GET", "/market-data/instruments/rates", params={"instrumentIds": ids})

    async def get_candles(
        self,
        instrument_id: int,
        direction: Literal["before", "after"] = "before",
        interval: str = "OneHour",
        count: int = 600,
    ) -> dict:
        path = f"/market-data/instruments/{instrument_id}/history/candles/{direction}/{interval}/{count}"
        return await self._request("GET", path)

    async def get_instrument_types(self) -> dict:
        return await self._request("GET", "/market-data/instrument-types")

    async def get_exchanges(self) -> dict:
        return await self._request("GET", "/market-data/exchanges")

    # Trading — environment-aware paths
    def _trade_prefix(self, env: str) -> str:
        return "/trading/execution/demo" if env == "demo" else "/trading/execution"

    def _info_prefix(self, env: str) -> str:
        return "/trading/info/demo" if env == "demo" else "/trading/info/real"

    # Open orders
    async def open_order_by_amount(self, env: str, instrument_id: int, amount: float,
                                   is_buy: bool, leverage: int = 1,
                                   stop_loss_rate: float | None = None,
                                   take_profit_rate: float | None = None) -> dict:
        body: dict[str, Any] = {
            "InstrumentId": instrument_id,
            "Amount": amount,
            "IsBuy": is_buy,
            "Leverage": leverage,
        }
        if stop_loss_rate is not None:
            body["StopLossRate"] = stop_loss_rate
        if take_profit_rate is not None:
            body["TakeProfitRate"] = take_profit_rate
        return await self._request("POST", f"{self._trade_prefix(env)}/market-open-orders/by-amount", json=body)

    async def open_order_by_units(self, env: str, instrument_id: int, units: float,
                                  is_buy: bool, leverage: int = 1,
                                  stop_loss_rate: float | None = None,
                                  take_profit_rate: float | None = None) -> dict:
        body: dict[str, Any] = {
            "InstrumentId": instrument_id,
            "Units": units,
            "IsBuy": is_buy,
            "Leverage": leverage,
        }
        if stop_loss_rate is not None:
            body["StopLossRate"] = stop_loss_rate
        if take_profit_rate is not None:
            body["TakeProfitRate"] = take_profit_rate
        return await self._request("POST", f"{self._trade_prefix(env)}/market-open-orders/by-units", json=body)

    async def place_limit_order(self, env: str, instrument_id: int, rate: float,
                                is_buy: bool, amount: float, leverage: int = 1,
                                stop_loss_rate: float | None = None,
                                take_profit_rate: float | None = None) -> dict:
        body: dict[str, Any] = {
            "InstrumentId": instrument_id,
            "Rate": rate,
            "Amount": amount,
            "IsBuy": is_buy,
            "Leverage": leverage,
        }
        if stop_loss_rate is not None:
            body["StopLossRate"] = stop_loss_rate
        if take_profit_rate is not None:
            body["TakeProfitRate"] = take_profit_rate
        return await self._request("POST", f"{self._trade_prefix(env)}/limit-orders", json=body)

    async def close_position(self, env: str, position_id: int,
                             units_to_deduct: float | None = None) -> dict:
        body: dict[str, Any] = {"UnitsToDeduct": units_to_deduct}
        return await self._request(
            "POST",
            f"{self._trade_prefix(env)}/market-close-orders/positions/{position_id}",
            json=body,
        )

    async def cancel_limit_order(self, env: str, order_id: int) -> dict | None:
        return await self._request("DELETE", f"{self._trade_prefix(env)}/limit-orders/{order_id}")

    async def cancel_open_order(self, env: str, order_id: int) -> dict | None:
        return await self._request("DELETE", f"{self._trade_prefix(env)}/market-open-orders/{order_id}")

    async def cancel_close_order(self, env: str, order_id: int) -> dict | None:
        return await self._request("DELETE", f"{self._trade_prefix(env)}/market-close-orders/{order_id}")

    # Info / Portfolio
    async def get_pnl(self, env: str) -> dict:
        return await self._request("GET", f"{self._info_prefix(env)}/pnl")

    async def get_portfolio(self, env: str) -> dict:
        path = "/trading/info/demo/portfolio" if env == "demo" else "/trading/info/portfolio"
        return await self._request("GET", path)

    async def get_order_info(self, env: str, order_id: int) -> dict:
        return await self._request("GET", f"{self._info_prefix(env)}/orders/{order_id}")

    async def get_trade_history(self) -> dict:
        return await self._request("GET", "/trading/info/trade/history")

    # Agent Portfolios
    async def get_agent_portfolios(self) -> dict:
        return await self._request("GET", "/agent-portfolios")

    async def create_agent_portfolio(self, name: str, investment_amount: float) -> dict:
        return await self._request("POST", "/agent-portfolios", json={
            "agentPortfolioName": name,
            "investmentAmountInUsd": investment_amount,
        })

    async def delete_agent_portfolio(self, portfolio_id: str) -> dict | None:
        return await self._request("DELETE", f"/agent-portfolios/{portfolio_id}")

    # Watchlists
    async def get_watchlists(self) -> dict:
        return await self._request("GET", "/watchlists")

    async def create_watchlist(self, name: str) -> dict:
        return await self._request("POST", "/watchlists", params={"name": name})

    async def delete_watchlist(self, watchlist_id: str) -> dict | None:
        return await self._request("DELETE", f"/watchlists/{watchlist_id}")

    async def add_watchlist_items(self, watchlist_id: str, instrument_ids: list[int]) -> dict:
        return await self._request("POST", f"/watchlists/{watchlist_id}/items", json=instrument_ids)

    async def remove_watchlist_items(self, watchlist_id: str, instrument_ids: list[int]) -> dict | None:
        return await self._request("DELETE", f"/watchlists/{watchlist_id}/items", json=instrument_ids)

    async def get_market_recommendations(self, count: int = 10) -> dict:
        return await self._request("GET", f"/market-recommendations/{count}")

    # Users Info
    async def search_users(self, **kwargs: Any) -> dict:
        return await self._request("GET", "/user-info/people/search", params=kwargs)

    async def get_user_gain(self, username: str) -> dict:
        return await self._request("GET", f"/user-info/people/{username}/gain")

    async def get_user_portfolio(self, username: str) -> dict:
        return await self._request("GET", f"/user-info/people/{username}/portfolio/live")

    # Cleanup
    async def close(self) -> None:
        await self._http.aclose()
