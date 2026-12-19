//+------------------------------------------------------------------+
//| SocketServer.mqh — TCP server socket wrapper for MQL5            |
//| ArpaBox Bridge EA                                                |
//+------------------------------------------------------------------+
#ifndef ARPABOX_SOCKET_SERVER_MQH
#define ARPABOX_SOCKET_SERVER_MQH

#include <ArpaBox/socketlib.mqh>

class CSocketServer {
private:
    SOCKET64 m_socket;

public:
    CSocketServer()  { m_socket = INVALID_SOCKET64; }
    ~CSocketServer() { Close(); }

    bool CreateServer(int port) {
        m_socket = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (m_socket == INVALID_SOCKET64) {
            Print("[Bridge] Socket creation failed: ", WSAErrorDescript(WSAGetLastError()));
            return false;
        }

        // SO_REUSEADDR — allow rebind after restart
        int optval = 1;
        char optvalArr[4];
        RtlMoveMemory(optvalArr, optval, 4);
        if (setsockopt(m_socket, SOL_SOCKET, SO_REUSEADDR, optvalArr, ArraySize(optvalArr)) == SOCKET_ERROR) {
            Print("[Bridge] setsockopt SO_REUSEADDR failed: ", WSAErrorDescript(WSAGetLastError()));
            Close();
            return false;
        }

        sockaddr_in addr;
        addr.sin_family = AF_INET;
        addr.sin_addr   = 0x00000000; // INADDR_ANY
        addr.sin_port   = htons((ushort)port);

        ref_sockaddr ref;
        sockaddrIn2RefSockaddr(addr, ref);

        if (bind(m_socket, ref.ref, sizeof(addr)) == SOCKET_ERROR) {
            Print("[Bridge] bind failed on port ", port, ": ", WSAErrorDescript(WSAGetLastError()));
            Close();
            return false;
        }
        if (listen(m_socket, SOMAXCONN) == SOCKET_ERROR) {
            Print("[Bridge] listen failed: ", WSAErrorDescript(WSAGetLastError()));
            Close();
            return false;
        }
        if (!SetNonBlocking()) {
            Print("[Bridge] Failed to set non-blocking mode");
            Close();
            return false;
        }

        Print("[Bridge] Listening on port ", port);
        return true;
    }

    SOCKET64 AcceptClient() {
        sockaddr_in clientAddr;
        int addrLen = sizeof(clientAddr);
        ref_sockaddr clientRef;
        sockaddrIn2RefSockaddr(clientAddr, clientRef);

        SOCKET64 clientSock = accept(m_socket, clientRef.ref, addrLen);
        if (clientSock != INVALID_SOCKET64) {
            int non_block = 1;
            ioctlsocket(clientSock, FIONBIO, non_block);
        }
        return clientSock;
    }

    bool     IsValid()    { return m_socket != INVALID_SOCKET64; }
    SOCKET64 GetSocket()  { return m_socket; }

    void Close() {
        if (m_socket != INVALID_SOCKET64) {
            closesocket(m_socket);
            m_socket = INVALID_SOCKET64;
        }
    }

private:
    bool SetNonBlocking() {
        int non_block = 1;
        return ioctlsocket(m_socket, FIONBIO, non_block) == NO_ERROR;
    }
};

#endif // ARPABOX_SOCKET_SERVER_MQH
