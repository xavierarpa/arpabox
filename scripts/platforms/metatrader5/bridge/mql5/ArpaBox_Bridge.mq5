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

CSocketServer g_server;
SOCKET64      g_clients[];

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
}
