//+------------------------------------------------------------------+
//| BridgeStream.mqh — WebSocket subscription state and tick fanout   |
//| Used by ArpaBox Bridge EA. Streams MqlTick updates as JSON.       |
//|                                                                  |
//| Wire protocol (text frames, JSON):                                |
//|   client → server                                                 |
//|     {"action":"subscribe","symbols":["XAUUSD","EURUSD"]}          |
//|     {"action":"unsubscribe","symbols":["EURUSD"]}                 |
//|     {"action":"ping"}                                             |
//|   server → client                                                 |
//|     {"type":"ack","action":"subscribe","subs":",XAUUSD,"}         |
//|     {"type":"tick","symbol":"XAUUSD","bid":...,"ask":...,         |
//|      "last":...,"volume":...,"time":...,"time_msc":...}           |
//|     {"type":"pong"}                                               |
//+------------------------------------------------------------------+
#ifndef ARPABOX_BRIDGE_STREAM_MQH
#define ARPABOX_BRIDGE_STREAM_MQH

#include <ArpaBox/WebSocket.mqh>
#include <ArpaBox/HttpLib.mqh>

// Subscriptions are stored as a comma-bounded CSV ",SYM1,SYM2," so that
// membership is a single StringFind(",SYM,") and add/remove are string ops.
struct WsBridgeClient {
    SOCKET64 sock;
    string   subs;
    char     inbuf[];
    int      inbufLen;
};

//+------------------------------------------------------------------+
//| Minimal JSON helpers (input is from our own clients, well-formed)|
//+------------------------------------------------------------------+
bool StreamGetJsonAction(const string body, string &action) {
    int kpos = StringFind(body, "\"action\"");
    if (kpos < 0) return false;
    int q1 = StringFind(body, "\"", kpos + 8);
    if (q1 < 0) return false;
    int q2 = StringFind(body, "\"", q1 + 1);
    if (q2 < 0) return false;
    action = StringSubstr(body, q1 + 1, q2 - q1 - 1);
    return true;
}

bool StreamExtractSymbolsArray(const string body, string &inner) {
    int kpos = StringFind(body, "\"symbols\"");
    if (kpos < 0) return false;
    int b1 = StringFind(body, "[", kpos);
    if (b1 < 0) return false;
    int b2 = StringFind(body, "]", b1);
    if (b2 < 0) return false;
    inner = StringSubstr(body, b1 + 1, b2 - b1 - 1);
    return true;
}

int StreamParseSymbolList(const string inner, string &out[]) {
    int len = StringLen(inner);
    int count = 0;
    int i = 0;
    ArrayResize(out, 0);
    while (i < len) {
        int q1 = StringFind(inner, "\"", i);
        if (q1 < 0) break;
        int q2 = StringFind(inner, "\"", q1 + 1);
        if (q2 < 0) break;
        string sym = StringSubstr(inner, q1 + 1, q2 - q1 - 1);
        StringTrimLeft(sym);
        StringTrimRight(sym);
        if (StringLen(sym) > 0) {
            ArrayResize(out, count + 1);
            out[count] = sym;
            count++;
        }
        i = q2 + 1;
    }
    return count;
}

//+------------------------------------------------------------------+
//| Subs CSV helpers — operate on ",a,b,c," strings                   |
//+------------------------------------------------------------------+
bool StreamSubsContains(const string subs, const string sym) {
    return StringFind(subs, "," + sym + ",") >= 0;
}

void StreamSubsAdd(string &subs, const string sym) {
    if (StringLen(subs) == 0) subs = ",";
    if (!StreamSubsContains(subs, sym))
        subs = subs + sym + ",";
}

void StreamSubsRemove(string &subs, const string sym) {
    StringReplace(subs, "," + sym + ",", ",");
}

//+------------------------------------------------------------------+
//| Initialize a freshly-accepted WS client                          |
//+------------------------------------------------------------------+
void StreamClientInit(WsBridgeClient &c, SOCKET64 sock) {
    c.sock = sock;
    c.subs = ",";
    ArrayResize(c.inbuf, 0);
    c.inbufLen = 0;
}

//+------------------------------------------------------------------+
//| Handle one inbound text frame. Returns false if the client should |
//| be closed.                                                        |
//+------------------------------------------------------------------+
bool StreamHandleClientText(WsBridgeClient &client, const string body) {
    string action;
    if (!StreamGetJsonAction(body, action))
        return true; // ignore unknown payloads

    if (action == "ping") {
        WsSendText(client.sock, "{\"type\":\"pong\"}");
        return true;
    }

    if (action == "subscribe" || action == "unsubscribe") {
        string inner;
        if (!StreamExtractSymbolsArray(body, inner)) return true;

        string list[];
        int n = StreamParseSymbolList(inner, list);
        for (int i = 0; i < n; i++) {
            string sym = list[i];
            if (action == "subscribe") {
                StreamSubsAdd(client.subs, sym);
                SymbolSelect(sym, true); // ensure ticks flow to the terminal
            } else {
                StreamSubsRemove(client.subs, sym);
            }
        }

        string ack =
            "{\"type\":\"ack\",\"action\":\"" + action +
            "\",\"subs\":\"" + JsonEscape(client.subs) + "\"}";
        WsSendText(client.sock, ack);
        return true;
    }

    return true;
}

//+------------------------------------------------------------------+
//| Build union of all symbols subscribed across all clients         |
//+------------------------------------------------------------------+
int StreamCollectSymbols(WsBridgeClient &clients[], string &out[]) {
    ArrayResize(out, 0);
    int n = 0;
    int total = ArraySize(clients);
    for (int c = 0; c < total; c++) {
        string subs = clients[c].subs;
        int len = StringLen(subs);
        int i = 1; // skip leading ','
        while (i < len) {
            int next = StringFind(subs, ",", i);
            if (next < 0) break;
            if (next > i) {
                string sym = StringSubstr(subs, i, next - i);
                bool already = false;
                for (int k = 0; k < n; k++) {
                    if (out[k] == sym) { already = true; break; }
                }
                if (!already) {
                    ArrayResize(out, n + 1);
                    out[n] = sym;
                    n++;
                }
            }
            i = next + 1;
        }
    }
    return n;
}

//+------------------------------------------------------------------+
//| Build a tick JSON payload                                         |
//+------------------------------------------------------------------+
string StreamBuildTickJson(const string symbol, const MqlTick &tick) {
    int digits = (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS);
    return JObj(
        JStr("type", "tick") + "," +
        JStr("symbol", symbol) + "," +
        JDbl("bid", tick.bid, digits) + "," +
        JDbl("ask", tick.ask, digits) + "," +
        JDbl("last", tick.last, digits) + "," +
        JInt("volume", (long)tick.volume) + "," +
        JInt("time", (long)tick.time) + "," +
        JInt("time_msc", tick.time_msc)
    );
}

#endif // ARPABOX_BRIDGE_STREAM_MQH
