//+------------------------------------------------------------------+
//| socketlib.mqh — Minimal Winsock2 types + imports for MQL5        |
//| Based on Winsock2 API (public Windows API declarations)          |
//| Inspired by Alexey Sergeev's socketlib (mql5.com/en/articles/2599)|
//+------------------------------------------------------------------+
#ifndef ARPABOX_SOCKETLIB_MQH
#define ARPABOX_SOCKETLIB_MQH

// --- Type aliases ---
#define BYTE                  uchar
#define WORD                  ushort
#define DWORD                 int
#define SOCKET64              ulong

#define MAKEWORD(a, b)        ((WORD)(((BYTE)(((ulong)(a)) & 0xff)) | ((WORD)((BYTE)(((ulong)(b)) & 0xff))) << 8))

// --- Socket constants ---
#define INVALID_SOCKET64      (SOCKET64)(~0)
#define SOCKET_ERROR          (-1)
#define NO_ERROR              0
#define SOMAXCONN             128

#define AF_INET               2
#define SOCK_STREAM           1
#define IPPROTO_TCP           6

#define SD_RECEIVE            0x00
#define SD_SEND               0x01
#define SD_BOTH               0x02
#define SOL_SOCKET            0xFFFF
#define SO_REUSEADDR          0x0004

// ioctlsocket constants — FIONBIO = 0x8004667E, expressed as signed int
#define FIONBIO               (int)0x8004667E

// --- WSA error codes (only the ones we actually check) ---
#define WSAEWOULDBLOCK        10035
#define WSAECONNRESET         10054
#define WSAECONNABORTED       10053
#define WSAEADDRINUSE         10048
#define WSAECONNREFUSED       10061
#define WSAENOTCONN           10057

// --- Structs ---
struct WSAData {
    WORD    wVersion;
    WORD    wHighVersion;
    char    szDescription[257];
    char    szSystemStatus[129];
    ushort  iMaxSockets;
    ushort  iMaxUdpDg;
    char    lpVendorInfo[];
};
#define LPWSADATA char&

struct sockaddr_in {
    ushort  sin_family;
    ushort  sin_port;
    ulong   sin_addr;
    char    sin_zero[8];
};

struct sockaddr {
    ushort  sa_family;
    char    sa_data[14];
};
#define LPSOCKADDR char&

union ref_sockaddr {
    char        ref[2+14];
    sockaddr_in in;
};

// --- Helper: convert sockaddr_in to ref_sockaddr byte array ---
void sockaddrIn2RefSockaddr(sockaddr_in &sai, ref_sockaddr &rsa) {
    rsa.ref[ 0] = (char)((sai.sin_family      ) & 0xff);
    rsa.ref[ 1] = (char)((sai.sin_family >> 8  )       );
    rsa.ref[ 2] = (char)((sai.sin_port         ) & 0xff);
    rsa.ref[ 3] = (char)((sai.sin_port >> 8    )       );
    rsa.ref[ 4] = (char)((sai.sin_addr         ) & 0xff);
    rsa.ref[ 5] = (char)((sai.sin_addr >>  8   ) & 0xff);
    rsa.ref[ 6] = (char)((sai.sin_addr >> 16   ) & 0xff);
    rsa.ref[ 7] = (char)((sai.sin_addr >> 24   ) & 0xff);
    rsa.ref[ 8] = (char)((sai.sin_addr >> 32   ) & 0xff);
    rsa.ref[ 9] = (char)((sai.sin_addr >> 40   ) & 0xff);
    rsa.ref[10] = (char)((sai.sin_addr >> 48   ) & 0xff);
    rsa.ref[11] = (char)((sai.sin_addr >> 56   ) & 0xff);
    rsa.ref[12] = 0;
    rsa.ref[13] = 0;
    rsa.ref[14] = 0;
    rsa.ref[15] = 0;
}

// --- Winsock2 DLL imports ---
#import "Ws2_32.dll"
int      WSAStartup(WORD wVersionRequested, LPWSADATA lpWSAData[]);
int      WSACleanup();
int      WSAGetLastError();
ushort   htons(ushort hostshort);
ushort   ntohs(ushort netshort);
SOCKET64 socket(int af, int type, int protocol);
int      ioctlsocket(SOCKET64 s, int cmd, int &argp);
int      shutdown(SOCKET64 s, int how);
int      closesocket(SOCKET64 s);
int      bind(SOCKET64 s, LPSOCKADDR name[], int namelen);
int      listen(SOCKET64 s, int backlog);
SOCKET64 accept(SOCKET64 s, LPSOCKADDR addr[], int &addrlen);
int      send(SOCKET64 s, char &buf[], int len, int flags);
int      recv(SOCKET64 s, char &buf[], int len, int flags);
int      setsockopt(SOCKET64 s, int level, int optname, char &optval[], int optlen);
#import

// --- kernel32 for int-to-char-array conversion (needed by setsockopt) ---
#import "kernel32.dll"
void RtlMoveMemory(char &dest[], int &src, int length);
#import

// --- Minimal error description ---
string WSAErrorDescript(int code) {
    switch (code) {
        case WSAEWOULDBLOCK:   return "(#10035) Resource temporarily unavailable";
        case WSAECONNRESET:    return "(#10054) Connection reset by peer";
        case WSAECONNABORTED:  return "(#10053) Software caused connection abort";
        case WSAEADDRINUSE:    return "(#10048) Address already in use";
        case WSAECONNREFUSED:  return "(#10061) Connection refused";
        case WSAENOTCONN:      return "(#10057) Socket is not connected";
    }
    return "(#" + IntegerToString(code) + ") Winsock error";
}

#endif // ARPABOX_SOCKETLIB_MQH
