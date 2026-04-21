//+------------------------------------------------------------------+
//| BridgeEndpoints.mqh — HTTP route handlers for ArpaBox Bridge EA  |
//| Reads MT5 account, position, and order data; returns JSON        |
//+------------------------------------------------------------------+
#ifndef ARPABOX_BRIDGE_ENDPOINTS_MQH
#define ARPABOX_BRIDGE_ENDPOINTS_MQH

#include <ArpaBox/HttpLib.mqh>
#include <Trade/Trade.mqh>
#include <Trade/PositionInfo.mqh>
#include <Trade/OrderInfo.mqh>
#include <Trade/DealInfo.mqh>
#include <Trade/HistoryOrderInfo.mqh>
#include <Trade/AccountInfo.mqh>

//+------------------------------------------------------------------+
//| Route dispatcher                                                 |
//| Returns true if a route was matched, false for 404               |
//+------------------------------------------------------------------+
bool HandleRoute(SOCKET64 sock, HttpRequest &req, const string &authToken) {
    // --- Auth check ---
    if (StringLen(authToken) > 0) {
        string token = GetHeader(req, "x-auth-token");
        if (token != authToken) {
            SendJsonResponse(sock, 401, "{\"error\":\"unauthorized\"}");
            return true;
        }
    }

    // --- CORS preflight ---
    if (req.method == "OPTIONS") {
        string headers =
            "HTTP/1.1 204 No Content\r\n"
            "Access-Control-Allow-Origin: *\r\n"
            "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
            "Access-Control-Allow-Headers: Content-Type, X-Auth-Token\r\n"
            "Access-Control-Max-Age: 86400\r\n"
            "Content-Length: 0\r\n"
            "Connection: close\r\n\r\n";
        char out[];
        StringToCharArray(headers, out, 0, WHOLE_ARRAY, CP_UTF8);
        send(sock, out, StringLen(headers), 0);
        return true;
    }

    // --- Route matching ---
    if (req.path == "/api/health")           { HandleHealth(sock);              return true; }
    if (req.path == "/api/account-info")     { HandleAccountInfo(sock);         return true; }
    if (req.path == "/api/positions")        { HandlePositions(sock);           return true; }
    if (req.path == "/api/orders")           { HandleOrders(sock);              return true; }
    if (req.path == "/api/symbol-info")      { HandleSymbolInfo(sock, req);     return true; }
    if (req.path == "/api/tick")             { HandleTick(sock, req);           return true; }
    if (req.path == "/api/history/deals")    { HandleHistoryDeals(sock, req);   return true; }
    if (req.path == "/api/close-position" && req.method == "POST") { HandleClosePosition(sock, req); return true; }
    if (req.path == "/api/close-all"      && req.method == "POST") { HandleCloseAll(sock);           return true; }

    return false; // 404
}

//+------------------------------------------------------------------+
//| GET /api/health                                                  |
//+------------------------------------------------------------------+
void HandleHealth(SOCKET64 sock) {
    string json = JObj(
        JBool("ok", true) + "," +
        JInt("login", AccountInfoInteger(ACCOUNT_LOGIN)) + "," +
        JStr("server", AccountInfoString(ACCOUNT_SERVER)) + "," +
        JStr("name", AccountInfoString(ACCOUNT_NAME)) + "," +
        JStr("company", AccountInfoString(ACCOUNT_COMPANY)) + "," +
        JInt("build", TerminalInfoInteger(TERMINAL_BUILD))
    );
    SendJsonResponse(sock, 200, json);
}

//+------------------------------------------------------------------+
//| GET /api/account-info                                            |
//+------------------------------------------------------------------+
void HandleAccountInfo(SOCKET64 sock) {
    string json = JObj(
        JInt("login", AccountInfoInteger(ACCOUNT_LOGIN)) + "," +
        JStr("server", AccountInfoString(ACCOUNT_SERVER)) + "," +
        JStr("name", AccountInfoString(ACCOUNT_NAME)) + "," +
        JStr("currency", AccountInfoString(ACCOUNT_CURRENCY)) + "," +
        JDbl("balance", AccountInfoDouble(ACCOUNT_BALANCE), 2) + "," +
        JDbl("equity", AccountInfoDouble(ACCOUNT_EQUITY), 2) + "," +
        JDbl("margin", AccountInfoDouble(ACCOUNT_MARGIN), 2) + "," +
        JDbl("free_margin", AccountInfoDouble(ACCOUNT_MARGIN_FREE), 2) + "," +
        JDbl("margin_level", AccountInfoDouble(ACCOUNT_MARGIN_LEVEL), 2) + "," +
        JDbl("profit", AccountInfoDouble(ACCOUNT_PROFIT), 2) + "," +
        JInt("leverage", AccountInfoInteger(ACCOUNT_LEVERAGE)) + "," +
        JBool("trade_allowed", (bool)AccountInfoInteger(ACCOUNT_TRADE_ALLOWED)) + "," +
        JBool("trade_expert", (bool)AccountInfoInteger(ACCOUNT_TRADE_EXPERT)) + "," +
        JInt("trade_mode", AccountInfoInteger(ACCOUNT_TRADE_MODE))
    );
    SendJsonResponse(sock, 200, json);
}

//+------------------------------------------------------------------+
//| GET /api/positions                                               |
//+------------------------------------------------------------------+
void HandlePositions(SOCKET64 sock) {
    int total = PositionsTotal();
    string items = "";

    for (int i = 0; i < total; i++) {
        ulong ticket = PositionGetTicket(i);
        if (ticket == 0) continue;

        string posType = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? "buy" : "sell";
        int digits = (int)SymbolInfoInteger(PositionGetString(POSITION_SYMBOL), SYMBOL_DIGITS);

        string item = JObj(
            JInt("ticket", (long)ticket) + "," +
            JStr("symbol", PositionGetString(POSITION_SYMBOL)) + "," +
            JStr("type", posType) + "," +
            JDbl("volume", PositionGetDouble(POSITION_VOLUME), 2) + "," +
            JDbl("open_price", PositionGetDouble(POSITION_PRICE_OPEN), digits) + "," +
            JDbl("current_price", PositionGetDouble(POSITION_PRICE_CURRENT), digits) + "," +
            JDbl("sl", PositionGetDouble(POSITION_SL), digits) + "," +
            JDbl("tp", PositionGetDouble(POSITION_TP), digits) + "," +
            JDbl("profit", PositionGetDouble(POSITION_PROFIT), 2) + "," +
            JDbl("swap", PositionGetDouble(POSITION_SWAP), 2) + "," +
            JInt("magic", PositionGetInteger(POSITION_MAGIC)) + "," +
            JStr("comment", PositionGetString(POSITION_COMMENT)) + "," +
            JInt("open_time", PositionGetInteger(POSITION_TIME))
        );

        if (StringLen(items) > 0) items += ",";
        items += item;
    }

    SendJsonResponse(sock, 200, JArr(items));
}

//+------------------------------------------------------------------+
//| GET /api/orders (pending orders only)                            |
//+------------------------------------------------------------------+
void HandleOrders(SOCKET64 sock) {
    int total = OrdersTotal();
    string items = "";

    for (int i = 0; i < total; i++) {
        ulong ticket = OrderGetTicket(i);
        if (ticket == 0) continue;

        string orderType;
        switch ((int)OrderGetInteger(ORDER_TYPE)) {
            case ORDER_TYPE_BUY_LIMIT:       orderType = "buy_limit";       break;
            case ORDER_TYPE_SELL_LIMIT:      orderType = "sell_limit";      break;
            case ORDER_TYPE_BUY_STOP:        orderType = "buy_stop";        break;
            case ORDER_TYPE_SELL_STOP:       orderType = "sell_stop";       break;
            case ORDER_TYPE_BUY_STOP_LIMIT:  orderType = "buy_stop_limit";  break;
            case ORDER_TYPE_SELL_STOP_LIMIT: orderType = "sell_stop_limit"; break;
            default:                         orderType = "unknown";
        }

        int digits = (int)SymbolInfoInteger(OrderGetString(ORDER_SYMBOL), SYMBOL_DIGITS);

        string item = JObj(
            JInt("ticket", (long)ticket) + "," +
            JStr("symbol", OrderGetString(ORDER_SYMBOL)) + "," +
            JStr("type", orderType) + "," +
            JDbl("volume_initial", OrderGetDouble(ORDER_VOLUME_INITIAL), 2) + "," +
            JDbl("volume_current", OrderGetDouble(ORDER_VOLUME_CURRENT), 2) + "," +
            JDbl("open_price", OrderGetDouble(ORDER_PRICE_OPEN), digits) + "," +
            JDbl("sl", OrderGetDouble(ORDER_SL), digits) + "," +
            JDbl("tp", OrderGetDouble(ORDER_TP), digits) + "," +
            JInt("magic", OrderGetInteger(ORDER_MAGIC)) + "," +
            JStr("comment", OrderGetString(ORDER_COMMENT)) + "," +
            JInt("time_setup", OrderGetInteger(ORDER_TIME_SETUP))
        );

        if (StringLen(items) > 0) items += ",";
        items += item;
    }

    SendJsonResponse(sock, 200, JArr(items));
}

//+------------------------------------------------------------------+
//| GET /api/symbol-info?symbol=XAUUSD                               |
//+------------------------------------------------------------------+
void HandleSymbolInfo(SOCKET64 sock, HttpRequest &req) {
    string symbol = GetQueryParam(req, "symbol");
    if (StringLen(symbol) == 0) {
        SendJsonResponse(sock, 400, "{\"error\":\"missing symbol parameter\"}");
        return;
    }
    if (!SymbolInfoInteger(symbol, SYMBOL_EXIST)) {
        SendJsonResponse(sock, 404, "{\"error\":\"symbol not found\"}");
        return;
    }

    int digits = (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS);
    string json = JObj(
        JStr("symbol", symbol) + "," +
        JInt("digits", digits) + "," +
        JDbl("point", SymbolInfoDouble(symbol, SYMBOL_POINT), digits + 1) + "," +
        JDbl("bid", SymbolInfoDouble(symbol, SYMBOL_BID), digits) + "," +
        JDbl("ask", SymbolInfoDouble(symbol, SYMBOL_ASK), digits) + "," +
        JDbl("spread", (double)SymbolInfoInteger(symbol, SYMBOL_SPREAD), 0) + "," +
        JDbl("volume_min", SymbolInfoDouble(symbol, SYMBOL_VOLUME_MIN), 2) + "," +
        JDbl("volume_max", SymbolInfoDouble(symbol, SYMBOL_VOLUME_MAX), 2) + "," +
        JDbl("volume_step", SymbolInfoDouble(symbol, SYMBOL_VOLUME_STEP), 2) + "," +
        JDbl("trade_tick_size", SymbolInfoDouble(symbol, SYMBOL_TRADE_TICK_SIZE), digits + 1) + "," +
        JDbl("trade_tick_value", SymbolInfoDouble(symbol, SYMBOL_TRADE_TICK_VALUE), 4) + "," +
        JDbl("swap_long", SymbolInfoDouble(symbol, SYMBOL_SWAP_LONG), 2) + "," +
        JDbl("swap_short", SymbolInfoDouble(symbol, SYMBOL_SWAP_SHORT), 2) + "," +
        JStr("currency_base", SymbolInfoString(symbol, SYMBOL_CURRENCY_BASE)) + "," +
        JStr("currency_profit", SymbolInfoString(symbol, SYMBOL_CURRENCY_PROFIT))
    );
    SendJsonResponse(sock, 200, json);
}

//+------------------------------------------------------------------+
//| GET /api/tick?symbol=XAUUSD                                      |
//+------------------------------------------------------------------+
void HandleTick(SOCKET64 sock, HttpRequest &req) {
    string symbol = GetQueryParam(req, "symbol");
    if (StringLen(symbol) == 0) {
        SendJsonResponse(sock, 400, "{\"error\":\"missing symbol parameter\"}");
        return;
    }

    MqlTick tick;
    if (!SymbolInfoTick(symbol, tick)) {
        SendJsonResponse(sock, 404, "{\"error\":\"tick not available\"}");
        return;
    }

    int digits = (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS);
    string json = JObj(
        JStr("symbol", symbol) + "," +
        JDbl("bid", tick.bid, digits) + "," +
        JDbl("ask", tick.ask, digits) + "," +
        JDbl("last", tick.last, digits) + "," +
        JInt("volume", (long)tick.volume) + "," +
        JInt("time", tick.time) + "," +
        JInt("time_msc", tick.time_msc)
    );
    SendJsonResponse(sock, 200, json);
}

//+------------------------------------------------------------------+
//| GET /api/history/deals?from=TIMESTAMP&to=TIMESTAMP               |
//+------------------------------------------------------------------+
void HandleHistoryDeals(SOCKET64 sock, HttpRequest &req) {
    string fromStr = GetQueryParam(req, "from");
    string toStr   = GetQueryParam(req, "to");

    datetime from = (StringLen(fromStr) > 0) ? (datetime)StringToInteger(fromStr) : TimeCurrent() - 86400;
    datetime to   = (StringLen(toStr) > 0)   ? (datetime)StringToInteger(toStr)   : TimeCurrent();

    if (!HistorySelect(from, to)) {
        SendJsonResponse(sock, 500, "{\"error\":\"history select failed\"}");
        return;
    }

    int total = HistoryDealsTotal();
    string items = "";

    for (int i = 0; i < total; i++) {
        ulong ticket = HistoryDealGetTicket(i);
        if (ticket == 0) continue;

        string dealType;
        switch ((int)HistoryDealGetInteger(ticket, DEAL_TYPE)) {
            case DEAL_TYPE_BUY:  dealType = "buy";  break;
            case DEAL_TYPE_SELL: dealType = "sell"; break;
            default:             dealType = "other";
        }

        string entry;
        switch ((int)HistoryDealGetInteger(ticket, DEAL_ENTRY)) {
            case DEAL_ENTRY_IN:    entry = "in";    break;
            case DEAL_ENTRY_OUT:   entry = "out";   break;
            case DEAL_ENTRY_INOUT: entry = "inout"; break;
            default:               entry = "other";
        }

        string sym = HistoryDealGetString(ticket, DEAL_SYMBOL);
        int digits = (StringLen(sym) > 0) ? (int)SymbolInfoInteger(sym, SYMBOL_DIGITS) : 5;

        string item = JObj(
            JInt("ticket", (long)ticket) + "," +
            JStr("symbol", sym) + "," +
            JStr("type", dealType) + "," +
            JStr("entry", entry) + "," +
            JDbl("volume", HistoryDealGetDouble(ticket, DEAL_VOLUME), 2) + "," +
            JDbl("price", HistoryDealGetDouble(ticket, DEAL_PRICE), digits) + "," +
            JDbl("profit", HistoryDealGetDouble(ticket, DEAL_PROFIT), 2) + "," +
            JDbl("swap", HistoryDealGetDouble(ticket, DEAL_SWAP), 2) + "," +
            JDbl("commission", HistoryDealGetDouble(ticket, DEAL_COMMISSION), 2) + "," +
            JInt("magic", HistoryDealGetInteger(ticket, DEAL_MAGIC)) + "," +
            JStr("comment", HistoryDealGetString(ticket, DEAL_COMMENT)) + "," +
            JInt("time", HistoryDealGetInteger(ticket, DEAL_TIME))
        );

        if (StringLen(items) > 0) items += ",";
        items += item;
    }

    SendJsonResponse(sock, 200, JArr(items));
}

//+------------------------------------------------------------------+
//| POST /api/close-position  body: {"ticket":12345}                 |
//+------------------------------------------------------------------+
void HandleClosePosition(SOCKET64 sock, HttpRequest &req) {
    // Extract ticket from JSON body: find "ticket": NUMBER
    string body = req.body;
    int pos = StringFind(body, "\"ticket\"");
    if (pos < 0) {
        SendJsonResponse(sock, 400, "{\"error\":\"missing ticket\"}");
        return;
    }
    // Advance past "ticket" and any : or spaces to the number
    int start = pos + 8;
    while (start < StringLen(body) && (StringGetCharacter(body, start) == ':' ||
           StringGetCharacter(body, start) == ' ' ||
           StringGetCharacter(body, start) == '\t')) {
        start++;
    }
    int end = start;
    while (end < StringLen(body) && StringGetCharacter(body, end) >= '0' &&
           StringGetCharacter(body, end) <= '9') {
        end++;
    }
    if (end == start) {
        SendJsonResponse(sock, 400, "{\"error\":\"invalid ticket\"}");
        return;
    }
    ulong ticket = (ulong)StringToInteger(StringSubstr(body, start, end - start));

    if (!PositionSelectByTicket(ticket)) {
        SendJsonResponse(sock, 404, "{\"error\":\"position not found\"}");
        return;
    }

    CTrade trade;
    if (!trade.PositionClose(ticket)) {
        string err = "{\"error\":\"close failed\",\"code\":" + IntegerToString(trade.ResultRetcode()) + "}";
        SendJsonResponse(sock, 500, err);
        return;
    }

    SendJsonResponse(sock, 200, "{\"ok\":true}");
}

//+------------------------------------------------------------------+
//| POST /api/close-all                                              |
//+------------------------------------------------------------------+
void HandleCloseAll(SOCKET64 sock) {
    CTrade trade;
    int failed = 0;
    // Iterate backwards so closing doesn't shift indices
    int total = PositionsTotal();
    for (int i = total - 1; i >= 0; i--) {
        ulong ticket = PositionGetTicket(i);
        if (ticket == 0) continue;
        if (!trade.PositionClose(ticket)) failed++;
    }

    if (failed > 0) {
        SendJsonResponse(sock, 207, "{\"ok\":false,\"failed\":" + IntegerToString(failed) + "}");
    } else {
        SendJsonResponse(sock, 200, "{\"ok\":true}");
    }
}

#endif // ARPABOX_BRIDGE_ENDPOINTS_MQH
