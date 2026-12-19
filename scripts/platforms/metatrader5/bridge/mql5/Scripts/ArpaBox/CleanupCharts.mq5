//+------------------------------------------------------------------+
//| CleanupCharts.mq5 — Close all charts without arpabox marker     |
//|                                                                  |
//| Closes every chart in this terminal EXCEPT:                     |
//|   - The chart this script runs on                               |
//|   - Charts with "arpabox" anywhere in their CHART_COMMENT       |
//|                                                                  |
//| ArpaBox_Bridge sets CHART_COMMENT = "arpabox-bridge" on init.   |
//| Run this script once to clean up accumulated duplicate charts.  |
//| After recompiling ArpaBox_Bridge, cleanup is automatic on init. |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property version   "1.00"
#property script_show_inputs false

struct RECT {
     int left;
     int top;
     int right;
     int bottom;
};

#import "user32.dll"
   long GetParent(long hWnd);
    int GetClientRect(long hWnd, RECT& rect);
    int MoveWindow(long hWnd, int x, int y, int width, int height, int repaint);
   long SendMessageW(long hWnd, uint Msg, long wParam, long lParam);
#import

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

void OnStart() {
    long myChartId = ChartID();
    int  closed    = 0;

    long chartId = ChartFirst();
    while (chartId >= 0) {
        long next = ChartNext(chartId);

        if (chartId != myChartId) {
            string comment   = ChartGetString(chartId, CHART_COMMENT);
            bool   hasMarker = StringFind(StringToLower(comment), "arpabox") >= 0;

            if (!hasMarker) {
                string sym = ChartSymbol(chartId);
                Print("[CleanupCharts] Closing: ", sym,
                      " P", (int)ChartPeriod(chartId),
                      " comment='", comment, "' id=", chartId);
                ChartClose(chartId);
                closed++;
            }
        }

        chartId = next;
    }

    Print("[CleanupCharts] Done. Closed ", closed, " chart(s).");
    Sleep(300);
    ArrangeChartWindows();
    MessageBox("Closed " + IntegerToString(closed) + " chart(s). Only arpabox-marked charts remain.",
               "ArpaBox CleanupCharts", MB_ICONINFORMATION);
}
