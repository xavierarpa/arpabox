// MT5 streaming proxy — bridges browser WebSocket clients to the EA's /ws endpoint.
//
// Flow:
//   Browser  ──ws──►  Cockpit  ──ws──►  ArpaBox_Bridge EA  (per account)
//
// Auth:
//   - Browsers cannot set custom headers on `new WebSocket()`, so the cockpit
//     uses the EA auth token internally and is the only thing that talks to
//     the EA. Browser auth is handled at the cockpit layer (cookies/session).
//   - Upstream connection sets X-Auth-Token explicitly.
import WebSocket from 'ws';
import { getTerminalManager } from '../mt5/manager-singleton.js';
export function registerMt5StreamRoutes(app, upgradeWebSocket) {
    // GET /api/mt5/accounts/:accountId/stream — WebSocket proxy to the EA
    app.get('/api/mt5/accounts/:accountId/stream', upgradeWebSocket((c) => {
        const accountId = c.req.param('accountId');
        const tm = getTerminalManager();
        const inst = tm.getInstance(accountId);
        let upstream = null;
        let downstreamClosed = false;
        return {
            onOpen(_evt, ws) {
                if (!inst || !(inst.status === 'running' || inst.status === 'unhealthy')) {
                    ws.send(JSON.stringify({ type: 'error', error: 'terminal-not-running' }));
                    ws.close();
                    return;
                }
                const target = `ws://127.0.0.1:${inst.port}/ws`;
                upstream = new WebSocket(target, {
                    headers: inst.authToken ? { 'X-Auth-Token': inst.authToken } : {},
                });
                upstream.on('open', () => {
                    ws.send(JSON.stringify({ type: 'proxy-open', accountId, port: inst.port }));
                });
                upstream.on('message', (data, isBinary) => {
                    if (downstreamClosed || isBinary)
                        return;
                    // EA only emits text frames. Forward as text; drop unexpected binary.
                    ws.send(data.toString());
                });
                upstream.on('close', () => {
                    if (!downstreamClosed)
                        ws.close();
                });
                upstream.on('error', (err) => {
                    try {
                        ws.send(JSON.stringify({ type: 'error', error: 'upstream-failure', detail: String(err) }));
                    }
                    catch {
                        // browser already gone
                    }
                    if (!downstreamClosed)
                        ws.close();
                });
            },
            onMessage(evt, _ws) {
                if (!upstream || upstream.readyState !== WebSocket.OPEN)
                    return;
                const data = evt.data;
                if (typeof data === 'string') {
                    upstream.send(data);
                }
                else if (data instanceof ArrayBuffer) {
                    upstream.send(Buffer.from(data));
                }
                else if (Buffer.isBuffer(data)) {
                    upstream.send(data);
                }
            },
            onClose() {
                downstreamClosed = true;
                if (upstream && upstream.readyState <= WebSocket.OPEN) {
                    upstream.close();
                }
            },
        };
    }));
}
