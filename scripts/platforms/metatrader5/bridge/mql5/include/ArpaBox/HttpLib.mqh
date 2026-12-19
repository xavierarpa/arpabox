//+------------------------------------------------------------------+
//| HttpLib.mqh — HTTP request parsing + response building for MQL5  |
//| ArpaBox Bridge EA                                                |
//+------------------------------------------------------------------+
#ifndef ARPABOX_HTTP_LIB_MQH
#define ARPABOX_HTTP_LIB_MQH

#include <ArpaBox/socketlib.mqh>

// --- HTTP Request ---
struct HttpRequest {
    string method;              // GET, POST
    string path;                // /api/health
    string body;                // POST body
    string headers[];           // raw header lines
    string queryParams[][2];    // key-value pairs from query string
};

// --- HTTP Response ---
struct HttpResponse {
    SOCKET64 clientSocket;
    int      statusCode;
    string   body;
};

//+------------------------------------------------------------------+
//| Parse raw HTTP request string into HttpRequest struct             |
//+------------------------------------------------------------------+
HttpRequest ParseHttpRequest(string raw) {
    HttpRequest req;

    string lines[];
    string normalized = raw;
    StringReplace(normalized, "\r\n", "\n");
    int lineCount = StringSplit(normalized, '\n', lines);
    if (lineCount < 1) return req;

    // Parse request line: METHOD /path HTTP/1.1
    string parts[];
    int partCount = StringSplit(lines[0], ' ', parts);
    if (partCount < 2) return req;

    req.method = parts[0];

    // Separate path and query string
    int qpos = StringFind(parts[1], "?");
    if (qpos >= 0) {
        req.path = StringSubstr(parts[1], 0, qpos);
        string queryString = StringSubstr(parts[1], qpos + 1);

        // Parse query params
        string pairs[];
        int pairCount = StringSplit(queryString, '&', pairs);
        ArrayResize(req.queryParams, pairCount);
        for (int i = 0; i < pairCount; i++) {
            string kv[];
            int kvCount = StringSplit(pairs[i], '=', kv);
            req.queryParams[i][0] = (kvCount >= 1) ? kv[0] : "";
            req.queryParams[i][1] = (kvCount >= 2) ? kv[1] : "";
        }
    } else {
        req.path = parts[1];
    }

    // Collect headers + find body separator
    int bodyStart = -1;
    int headerIdx = 0;
    ArrayResize(req.headers, lineCount);
    for (int i = 1; i < lineCount; i++) {
        if (StringLen(lines[i]) == 0) {
            bodyStart = i + 1;
            break;
        }
        req.headers[headerIdx++] = lines[i];
    }
    ArrayResize(req.headers, headerIdx);

    // Extract body
    if (bodyStart > 0 && bodyStart < lineCount) {
        req.body = "";
        for (int i = bodyStart; i < lineCount; i++) {
            if (i > bodyStart) req.body += "\n";
            req.body += lines[i];
        }
    }

    return req;
}

//+------------------------------------------------------------------+
//| Get a specific header value by name (case-insensitive)           |
//+------------------------------------------------------------------+
string GetHeader(const HttpRequest &req, const string headerName) {
    string lower = headerName;
    StringToLower(lower);
    for (int i = 0; i < ArraySize(req.headers); i++) {
        string line = req.headers[i];
        int colon = StringFind(line, ":");
        if (colon < 0) continue;
        string key = StringSubstr(line, 0, colon);
        StringToLower(key);
        StringTrimLeft(key);
        StringTrimRight(key);
        if (key == lower) {
            string val = StringSubstr(line, colon + 1);
            StringTrimLeft(val);
            StringTrimRight(val);
            return val;
        }
    }
    return "";
}

//+------------------------------------------------------------------+
//| Get a query parameter value by key                               |
//+------------------------------------------------------------------+
string GetQueryParam(const HttpRequest &req, const string key) {
    for (int i = 0; i < ArrayRange(req.queryParams, 0); i++) {
        if (req.queryParams[i][0] == key)
            return req.queryParams[i][1];
    }
    return "";
}

//+------------------------------------------------------------------+
//| Send HTTP JSON response                                          |
//+------------------------------------------------------------------+
void SendJsonResponse(SOCKET64 sock, int statusCode, string json) {
    string statusText;
    switch (statusCode) {
        case 200: statusText = "OK";                    break;
        case 201: statusText = "Created";               break;
        case 400: statusText = "Bad Request";           break;
        case 401: statusText = "Unauthorized";          break;
        case 404: statusText = "Not Found";             break;
        case 405: statusText = "Method Not Allowed";    break;
        case 500: statusText = "Internal Server Error"; break;
        default:  statusText = IntegerToString(statusCode);
    }

    string response =
        "HTTP/1.1 " + IntegerToString(statusCode) + " " + statusText + "\r\n"
        "Content-Type: application/json\r\n"
        "Content-Length: " + IntegerToString(StringLen(json)) + "\r\n"
        "Access-Control-Allow-Origin: *\r\n"
        "Connection: close\r\n"
        "\r\n" +
        json;

    char out[];
    StringToCharArray(response, out, 0, WHOLE_ARRAY, CP_UTF8);
    // StringToCharArray adds null terminator; send StringLen bytes
    send(sock, out, StringLen(response), 0);
}

//+------------------------------------------------------------------+
//| JSON builder helpers (no external JSON library needed for output) |
//+------------------------------------------------------------------+
string JsonEscape(string val) {
    string out = val;
    StringReplace(out, "\\", "\\\\");
    StringReplace(out, "\"", "\\\"");
    StringReplace(out, "\n", "\\n");
    StringReplace(out, "\r", "\\r");
    StringReplace(out, "\t", "\\t");
    return out;
}

string JStr(string key, string val) {
    return "\"" + key + "\":\"" + JsonEscape(val) + "\"";
}

string JInt(string key, long val) {
    return "\"" + key + "\":" + IntegerToString(val);
}

string JDbl(string key, double val, int digits = 8) {
    return "\"" + key + "\":" + DoubleToString(val, digits);
}

string JBool(string key, bool val) {
    return "\"" + key + "\":" + (val ? "true" : "false");
}

// Wrap comma-separated pairs in braces: JObj(JStr("a","b") + "," + JInt("c",1))
string JObj(string content) {
    return "{" + content + "}";
}

// Wrap comma-separated items in brackets
string JArr(string content) {
    return "[" + content + "]";
}

#endif // ARPABOX_HTTP_LIB_MQH
