//+------------------------------------------------------------------+
//| WebSocket.mqh — RFC 6455 server-side WebSocket helpers for MQL5  |
//| Used by ArpaBox Bridge EA to push streaming data to the cockpit.  |
//|                                                                  |
//| Limitations (intentional, keep small):                            |
//|   - Single-fragment text frames only when sending                 |
//|   - Receives masked client frames up to 64 KB; rejects larger     |
//|   - No fragmentation reassembly on the client→server side         |
//+------------------------------------------------------------------+
#ifndef ARPABOX_WEBSOCKET_MQH
#define ARPABOX_WEBSOCKET_MQH

#include <ArpaBox/socketlib.mqh>

#define WS_OP_CONT     0x0
#define WS_OP_TEXT     0x1
#define WS_OP_BINARY   0x2
#define WS_OP_CLOSE    0x8
#define WS_OP_PING     0x9
#define WS_OP_PONG     0xA

#define WS_MAX_CLIENT_FRAME 65536
#define WS_GUID "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

//+------------------------------------------------------------------+
//| Compute Sec-WebSocket-Accept = base64(sha1(secKey + GUID))       |
//+------------------------------------------------------------------+
string WsAcceptKey(const string secKey) {
    string concat = secKey + WS_GUID;
    uchar src[];
    int n = StringToCharArray(concat, src, 0, StringLen(concat), CP_UTF8);
    if (n <= 0) return "";

    uchar emptyKey[];
    uchar sha1[];
    if (CryptEncode(CRYPT_HASH_SHA1, src, emptyKey, sha1) <= 0) return "";

    uchar b64[];
    if (CryptEncode(CRYPT_BASE64, sha1, emptyKey, b64) <= 0) return "";

    return CharArrayToString(b64, 0, WHOLE_ARRAY, CP_UTF8);
}

//+------------------------------------------------------------------+
//| Send 101 Switching Protocols handshake                            |
//+------------------------------------------------------------------+
bool WsSendHandshake(SOCKET64 sock, const string secKey) {
    string accept = WsAcceptKey(secKey);
    if (StringLen(accept) == 0) return false;

    string resp =
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        "Sec-WebSocket-Accept: " + accept + "\r\n"
        "\r\n";

    char out[];
    StringToCharArray(resp, out, 0, WHOLE_ARRAY, CP_UTF8);
    return send(sock, out, StringLen(resp), 0) != SOCKET_ERROR;
}

//+------------------------------------------------------------------+
//| Build an unmasked text frame (server→client, single fragment)    |
//+------------------------------------------------------------------+
void WsBuildTextFrame(const string payload, char &frame[]) {
    char body[];
    int n = StringToCharArray(payload, body, 0, WHOLE_ARRAY, CP_UTF8);
    int bodyLen = (n > 0) ? n - 1 : 0; // strip terminating null

    int headerLen;
    if (bodyLen < 126)        headerLen = 2;
    else if (bodyLen < 65536) headerLen = 4;
    else                      headerLen = 10;

    ArrayResize(frame, headerLen + bodyLen);
    frame[0] = (char)0x81; // FIN=1, opcode=text

    if (bodyLen < 126) {
        frame[1] = (char)bodyLen;
    } else if (bodyLen < 65536) {
        frame[1] = (char)126;
        frame[2] = (char)((bodyLen >> 8) & 0xFF);
        frame[3] = (char)(bodyLen & 0xFF);
    } else {
        frame[1] = (char)127;
        for (int i = 0; i < 4; i++) frame[2 + i] = 0;
        frame[6] = (char)((bodyLen >> 24) & 0xFF);
        frame[7] = (char)((bodyLen >> 16) & 0xFF);
        frame[8] = (char)((bodyLen >> 8) & 0xFF);
        frame[9] = (char)(bodyLen & 0xFF);
    }

    for (int i = 0; i < bodyLen; i++) frame[headerLen + i] = body[i];
}

bool WsSendText(SOCKET64 sock, const string payload) {
    char frame[];
    WsBuildTextFrame(payload, frame);
    return send(sock, frame, ArraySize(frame), 0) != SOCKET_ERROR;
}

//+------------------------------------------------------------------+
//| Build a control frame (close/ping/pong) with optional payload     |
//+------------------------------------------------------------------+
void WsBuildControlFrame(int opcode, const char &payload[], int payloadLen, char &frame[]) {
    if (payloadLen > 125) payloadLen = 125;
    ArrayResize(frame, 2 + payloadLen);
    frame[0] = (char)(0x80 | (opcode & 0x0F));
    frame[1] = (char)(payloadLen & 0x7F);
    for (int i = 0; i < payloadLen; i++) frame[2 + i] = payload[i];
}

bool WsSendClose(SOCKET64 sock) {
    char empty[];
    char frame[];
    WsBuildControlFrame(WS_OP_CLOSE, empty, 0, frame);
    return send(sock, frame, ArraySize(frame), 0) != SOCKET_ERROR;
}

bool WsSendPong(SOCKET64 sock, const char &payload[], int payloadLen) {
    char frame[];
    WsBuildControlFrame(WS_OP_PONG, payload, payloadLen, frame);
    return send(sock, frame, ArraySize(frame), 0) != SOCKET_ERROR;
}

//+------------------------------------------------------------------+
//| Append available bytes from a non-blocking socket to buffer       |
//| Returns: bytes received (>=0). Returns -1 if socket should close. |
//+------------------------------------------------------------------+
int WsRecvAppend(SOCKET64 sock, char &buffer[], int &bufferLen) {
    char tmp[4096];
    int n = recv(sock, tmp, ArraySize(tmp), 0);
    if (n > 0) {
        int newSize = bufferLen + n;
        if (ArraySize(buffer) < newSize) ArrayResize(buffer, newSize + 1024);
        for (int i = 0; i < n; i++) buffer[bufferLen + i] = tmp[i];
        bufferLen = newSize;
        return n;
    }
    if (n == 0) return -1;
    int err = WSAGetLastError();
    if (err == WSAEWOULDBLOCK) return 0;
    return -1;
}

//+------------------------------------------------------------------+
//| Try to parse one frame from buffer. Returns:                      |
//|    1 = frame parsed (opcode/payload set, buffer consumed)         |
//|    0 = not enough data yet                                        |
//|   -1 = protocol error or oversized → caller should close          |
//+------------------------------------------------------------------+
int WsTryParseFrame(char &buffer[], int &bufferLen, int &opcode, string &payload) {
    if (bufferLen < 2) return 0;

    int b0 = (uchar)buffer[0];
    int b1 = (uchar)buffer[1];
    bool fin    = (b0 & 0x80) != 0;
    opcode      = b0 & 0x0F;
    bool masked = (b1 & 0x80) != 0;
    long len    = b1 & 0x7F;
    int  headerLen = 2;

    if (len == 126) {
        if (bufferLen < 4) return 0;
        len = ((long)(uchar)buffer[2] << 8) | (uchar)buffer[3];
        headerLen = 4;
    } else if (len == 127) {
        if (bufferLen < 10) return 0;
        len = 0;
        for (int i = 0; i < 8; i++) len = (len << 8) | (uchar)buffer[2 + i];
        headerLen = 10;
    }

    if (!masked) return -1;                            // RFC 6455: client must mask
    if (len > WS_MAX_CLIENT_FRAME) return -1;          // refuse oversized client frames
    if (!fin) return -1;                               // we don't reassemble fragments

    int total = headerLen + 4 + (int)len;
    if (bufferLen < total) return 0;

    int maskOffset = headerLen;
    int dataOffset = headerLen + 4;

    char unmasked[];
    ArrayResize(unmasked, (int)len);
    for (int i = 0; i < (int)len; i++) {
        unmasked[i] = (char)((uchar)buffer[dataOffset + i] ^ (uchar)buffer[maskOffset + (i & 3)]);
    }

    if (opcode == WS_OP_TEXT || opcode == WS_OP_PING) {
        payload = (len > 0) ? CharArrayToString(unmasked, 0, (int)len, CP_UTF8) : "";
    } else {
        payload = "";
    }

    // Consume frame from buffer
    int remaining = bufferLen - total;
    for (int i = 0; i < remaining; i++) buffer[i] = buffer[total + i];
    bufferLen = remaining;

    return 1;
}

//+------------------------------------------------------------------+
//| Detect WebSocket upgrade request                                  |
//| (path passed externally; this only checks headers)                |
//+------------------------------------------------------------------+
bool IsWebSocketUpgrade(const string upgradeHeader, const string connectionHeader) {
    string up = upgradeHeader;          StringToLower(up);
    string conn = connectionHeader;     StringToLower(conn);
    return (StringFind(up, "websocket") >= 0) && (StringFind(conn, "upgrade") >= 0);
}

#endif // ARPABOX_WEBSOCKET_MQH
