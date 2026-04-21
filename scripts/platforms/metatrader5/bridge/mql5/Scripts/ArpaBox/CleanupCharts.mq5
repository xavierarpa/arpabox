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

#import "user32.dll"
   long FindWindowExW(long hWndParent, long hWndChildAfter, string lpszClass, string lpszWindow);
   bool PostMessageW(long hWnd, uint Msg, uint wParam, uint lParam);
#import

void TileChartWindows() {
    long hwndTerminal = TerminalInfoInteger(TERMINAL_HWND);
    long hwndMDI = FindWindowExW(hwndTerminal, 0, "MDIClient", NULL);
    if (hwndMDI != 0)
        PostMessageW(hwndMDI, 0x0226, 0, 0); // WM_MDITILE / MDITILE_VERTICAL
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
    TileChartWindows();
    MessageBox("Closed " + IntegerToString(closed) + " chart(s). Only arpabox-marked charts remain.",
               "ArpaBox CleanupCharts", MB_ICONINFORMATION);
}
