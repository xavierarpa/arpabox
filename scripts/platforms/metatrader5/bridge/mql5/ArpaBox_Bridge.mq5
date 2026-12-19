//+------------------------------------------------------------------+
//| ArpaBox_Bridge.mq5 — HTTP Bridge EA for ArpaBox                  |
//| Embeds an HTTP server inside MT5 terminal, exposing account data, |
//| positions, and orders via REST API. One instance per account.     |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property version   "1.00"
#property strict

struct RECT {
     int left;
     int top;
     int right;
     int bottom;
};

#include <ArpaBox/SocketServer.mqh>
#include <ArpaBox/HttpLib.mqh>
#include <ArpaBox/BridgeEndpoints.mqh>
#include <ArpaBox/WebSocket.mqh>
#include <ArpaBox/BridgeStream.mqh>

#import "user32.dll"
   long GetParent(long hWnd);
    int GetClientRect(long hWnd, RECT& rect);
    int MoveWindow(long hWnd, int x, int y, int width, int height, int repaint);
   long SendMessageW(long hWnd, uint Msg, long wParam, long lParam);
#import

bool g_pendingArrange = false;
int  g_arrangeDelayTicks = 0;

// Maximizes a single chart or tiles multiple charts in the MDI container.
void ArrangeChartWindows() {
    long hwndChart = ChartGetInteger(0, CHART_WINDOW_HANDLE);
    long hwndMDI = hwndChart != 0 ? GetParent(hwndChart) : 0;
    if (hwndMDI == 0 || hwndChart == 0)
        return;

    int chartCount = 0;
    for (long cid = ChartFirst(); cid >= 0; cid = ChartNext(cid))
        chartCount++;

    if (chartCount <= 1) {
        RECT rect;
        if (GetClientRect(hwndMDI, rect) != 0) {
            int width = rect.right - rect.left;
            int height = rect.bottom - rect.top;
            if (width > 0 && height > 0)
                MoveWindow(hwndChart, 0, 0, width, height, 1);
        }
        SendMessageW(hwndMDI, 0x0225, hwndChart, 0); // WM_MDIMAXIMIZE
    } else {
        SendMessageW(hwndMDI, 0x0226, 0, 0); // WM_MDITILE / MDITILE_VERTICAL
    }
}

// --- Inputs ---
input int    InpHttpPort  = 8890;  // HTTP server port
input string InpAuthToken = "";    // Auth token (empty = no auth)
input int    InpTimerMs   = 50;    // Timer interval (ms)

// --- Globals ---
#define RECV_BUFFER_SIZE 4096

CSocketServer  g_server;
SOCKET64       g_clients[];

// WebSocket streaming state
WsBridgeClient g_wsClients[];
string         g_streamSymCache[];   // symbols seen so far
long           g_streamLastMsc[];    // last broadcast time_msc per symbol

//+------------------------------------------------------------------+
//| Expert initialization                                            |
//+------------------------------------------------------------------+
int OnInit() {
    // Initialize Winsock
    char wsaData[];
    ArrayResize(wsaData, sizeof(WSAData));
    int res = WSAStartup(MAKEWORD(2, 2), wsaData);
    if (res != 0) {
        Print("[Bridge] WSAStartup failed: ", res);
        return INIT_FAILED;
    }

    // Create server socket
    if (!g_server.CreateServer(InpHttpPort)) {
        Print("[Bridge] Failed to start HTTP server on port ", InpHttpPort);
        WSACleanup();
        return INIT_FAILED;
    }

    EventSetMillisecondTimer(InpTimerMs);
    // Mark this chart as the active bridge chart.
    ChartSetString(0, CHART_COMMENT, "arpabox-bridge");

    // Close duplicate charts. Any chart marked with "arpabox" in its comment is
    // intentional (bridge = "arpabox-bridge", strategy EA = "arpabox-ea") and is kept.
    long myChart = ChartID();
    for (long cid = ChartFirst(); cid >= 0; ) {
        long next = ChartNext(cid);
        if (cid != myChart) {
            string comment = ChartGetString(cid, CHART_COMMENT);
            if (StringFind(StringToLower(comment), "arpabox") < 0)
                ChartClose(cid);
        }
        cid = next;
    }
    g_pendingArrange = true;
    g_arrangeDelayTicks = 4;

    Print("[Bridge] ArpaBox Bridge EA started - port ", InpHttpPort,
          ", login ", AccountInfoInteger(ACCOUNT_LOGIN),
          ", server ", AccountInfoString(ACCOUNT_SERVER));
    return INIT_SUCCEEDED;
}

//+------------------------------------------------------------------+
//| Expert deinitialization                                          |
//+------------------------------------------------------------------+
void OnDeinit(const int reason) {
    EventKillTimer();

    // Close all client sockets
    for (int i = 0; i < ArraySize(g_clients); i++) {
        if (g_clients[i] != INVALID_SOCKET64)
            closesocket(g_clients[i]);
    }
    ArrayResize(g_clients, 0);

    // Close all WebSocket clients
    for (int i = 0; i < ArraySize(g_wsClients); i++) {
        if (g_wsClients[i].sock != INVALID_SOCKET64) {
            WsSendClose(g_wsClients[i].sock);
            closesocket(g_wsClients[i].sock);
        }
    }
    ArrayResize(g_wsClients, 0);

    // Close server
    g_server.Close();
    WSACleanup();
    Print("[Bridge] ArpaBox Bridge EA stopped");
}

//+------------------------------------------------------------------+
//| Timer — accept connections and process requests                  |
//+------------------------------------------------------------------+
void OnTimer() {
    if (!g_server.IsValid()) return;

    if (g_pendingArrange) {
        if (g_arrangeDelayTicks > 0) {
            g_arrangeDelayTicks--;
        } else {
            ArrangeChartWindows();
            g_pendingArrange = false;
        }
    }

    // Accept new client connections
    SOCKET64 newSock = g_server.AcceptClient();
    while (newSock != INVALID_SOCKET64) {
        int n = ArraySize(g_clients);
        ArrayResize(g_clients, n + 1);
        g_clients[n] = newSock;
        newSock = g_server.AcceptClient();
    }

    // Process each client: read request → handle → respond → close
    for (int i = ArraySize(g_clients) - 1; i >= 0; i--) {
        SOCKET64 sock = g_clients[i];

        char buf[RECV_BUFFER_SIZE];
        int received = recv(sock, buf, ArraySize(buf), 0);

        if (received > 0) {
            string raw = CharArrayToString(buf, 0, received);
            HttpRequest req = ParseHttpRequest(raw);

            // --- WebSocket upgrade detection ---
            if (req.path == "/ws" &&
                IsWebSocketUpgrade(GetHeader(req, "upgrade"), GetHeader(req, "connection"))) {

                // Auth: header X-Auth-Token, or fallback to ?token= query param
                // (browsers cannot set custom headers when opening a WebSocket).
                if (StringLen(InpAuthToken) > 0) {
                    string token = GetHeader(req, "x-auth-token");
                    if (StringLen(token) == 0) token = GetQueryParam(req, "token");
                    if (token != InpAuthToken) {
                        SendJsonResponse(sock, 401, "{\"error\":\"unauthorized\"}");
                        closesocket(sock);
                        ArrayRemove(g_clients, i);
                        continue;
                    }
                }

                string secKey = GetHeader(req, "sec-websocket-key");
                if (StringLen(secKey) == 0 || !WsSendHandshake(sock, secKey)) {
                    closesocket(sock);
                    ArrayRemove(g_clients, i);
                    continue;
                }

                // Promote the socket to a WebSocket client and seed it.
                int wsIdx = ArraySize(g_wsClients);
                ArrayResize(g_wsClients, wsIdx + 1);
                StreamClientInit(g_wsClients[wsIdx], sock);
                WsSendText(sock,
                    "{\"type\":\"hello\",\"login\":" +
                    IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) + "}");

                ArrayRemove(g_clients, i);
                continue;
            }

            if (!HandleRoute(sock, req, InpAuthToken)) {
                // No route matched -> 404
                string errBody = "{\"error\":\"not found\",\"path\":\"" + JsonEscape(req.path) + "\"}";
                SendJsonResponse(sock, 404, errBody);
            }

            // Close client after response (HTTP/1.0 style, simple and safe)
            closesocket(sock);
            ArrayRemove(g_clients, i);

        } else if (received == 0 || (received < 0 && WSAGetLastError() != WSAEWOULDBLOCK)) {
            // Client disconnected or error (not just "would block")
            closesocket(sock);
            ArrayRemove(g_clients, i);
        }
        // received < 0 && WSAEWOULDBLOCK → no data yet, keep socket open
    }

    ProcessWsClients();
}

//+------------------------------------------------------------------+
//| Process WebSocket clients: read frames, broadcast tick updates    |
//+------------------------------------------------------------------+
void ProcessWsClients() {
    // 1) Drain inbound frames
    for (int i = ArraySize(g_wsClients) - 1; i >= 0; i--) {
        SOCKET64 sock = g_wsClients[i].sock;
        int got = WsRecvAppend(sock, g_wsClients[i].inbuf, g_wsClients[i].inbufLen);
        if (got < 0) {
            closesocket(sock);
            ArrayRemove(g_wsClients, i);
            continue;
        }

        bool keep = true;
        while (true) {
            int opcode;
            string payload;
            int r = WsTryParseFrame(g_wsClients[i].inbuf, g_wsClients[i].inbufLen, opcode, payload);
            if (r == 0) break;
            if (r < 0)  { keep = false; break; }

            if (opcode == WS_OP_TEXT) {
                if (!StreamHandleClientText(g_wsClients[i], payload)) { keep = false; break; }
            } else if (opcode == WS_OP_PING) {
                char pong[];
                int n = StringToCharArray(payload, pong, 0, WHOLE_ARRAY, CP_UTF8);
                int plen = (n > 0) ? n - 1 : 0;
                WsSendPong(sock, pong, plen);
            } else if (opcode == WS_OP_CLOSE) {
                WsSendClose(sock);
                keep = false;
                break;
            }
        }

        if (!keep) {
            closesocket(sock);
            ArrayRemove(g_wsClients, i);
        }
    }

    // 2) Poll subscribed symbols, broadcast new ticks
    if (ArraySize(g_wsClients) == 0) return;

    string symbols[];
    int symCount = StreamCollectSymbols(g_wsClients, symbols);
    for (int s = 0; s < symCount; s++) {
        string sym = symbols[s];
        MqlTick tick;
        if (!SymbolInfoTick(sym, tick)) continue;

        int idx = -1;
        int cacheCount = ArraySize(g_streamSymCache);
        for (int k = 0; k < cacheCount; k++) {
            if (g_streamSymCache[k] == sym) { idx = k; break; }
        }
        if (idx < 0) {
            // Seed the cache; skip the first observed tick so newly-subscribed
            // symbols don't dump a stale tick on connect.
            ArrayResize(g_streamSymCache, cacheCount + 1);
            ArrayResize(g_streamLastMsc, cacheCount + 1);
            g_streamSymCache[cacheCount] = sym;
            g_streamLastMsc[cacheCount]  = tick.time_msc;
            continue;
        }
        if (tick.time_msc <= g_streamLastMsc[idx]) continue;
        g_streamLastMsc[idx] = tick.time_msc;

        string payload = StreamBuildTickJson(sym, tick);
        for (int c = ArraySize(g_wsClients) - 1; c >= 0; c--) {
            if (!StreamSubsContains(g_wsClients[c].subs, sym)) continue;
            if (!WsSendText(g_wsClients[c].sock, payload)) {
                closesocket(g_wsClients[c].sock);
                ArrayRemove(g_wsClients, c);
            }
        }
    }
}
