"""WebSocket client for eToro real-time streaming."""

from __future__ import annotations

import asyncio
import json
import uuid
from typing import Any, Callable, Coroutine

import websockets
import websockets.client

WS_URL = "wss://ws.etoro.com/ws"


class EtoroWS:
    """Persistent WebSocket connection with auto-reconnect."""

    def __init__(self, api_key: str, user_key: str):
        self._api_key = api_key
        self._user_key = user_key
        self._ws: websockets.client.WebSocketClientProtocol | None = None
        self._handlers: dict[str, list[Callable[[dict], Coroutine]]] = {}
        self._running = False

    # -- connection lifecycle ------------------------------------------

    async def connect(self) -> None:
        self._ws = await websockets.connect(WS_URL)
        await self._authenticate()
        self._running = True

    async def _authenticate(self) -> None:
        msg = {
            "id": str(uuid.uuid4()),
            "operation": "Authenticate",
            "data": {
                "userKey": self._user_key,
                "apiKey": self._api_key,
            },
        }
        await self._ws.send(json.dumps(msg))
        resp = json.loads(await self._ws.recv())
        if not resp.get("success"):
            raise ConnectionError(f"WS auth failed: {resp.get('errorMessage', resp)}")

    async def disconnect(self) -> None:
        self._running = False
        if self._ws:
            await self._ws.close()
            self._ws = None

    # -- subscriptions --------------------------------------------------

    async def subscribe(self, topics: list[str], snapshot: bool = False) -> None:
        msg = {
            "id": str(uuid.uuid4()),
            "operation": "Subscribe",
            "data": {"topics": topics, "snapshot": snapshot},
        }
        await self._ws.send(json.dumps(msg))

    async def unsubscribe(self, topics: list[str]) -> None:
        msg = {
            "id": str(uuid.uuid4()),
            "operation": "Unsubscribe",
            "data": {"topics": topics},
        }
        await self._ws.send(json.dumps(msg))

    def on(self, topic: str, handler: Callable[[dict], Coroutine]) -> None:
        self._handlers.setdefault(topic, []).append(handler)

    # -- message loop ---------------------------------------------------

    async def listen(self) -> None:
        """Run the receive loop with automatic reconnect."""
        while self._running:
            try:
                async for raw in self._ws:
                    data = json.loads(raw)
                    for message in data.get("messages", []):
                        topic = message.get("topic", "")
                        content = message.get("content")
                        if isinstance(content, str):
                            content = json.loads(content)
                        payload = {"topic": topic, "type": message.get("type"), "content": content}
                        for handler in self._handlers.get(topic, []):
                            await handler(payload)
                        # Also fire wildcard handlers
                        for handler in self._handlers.get("*", []):
                            await handler(payload)
            except websockets.ConnectionClosed:
                if not self._running:
                    break
                await asyncio.sleep(5)
                try:
                    await self.connect()
                    # Re-subscribe to all topics
                    all_topics = [t for t in self._handlers if t != "*"]
                    if all_topics:
                        await self.subscribe(all_topics)
                except Exception:
                    await asyncio.sleep(10)
