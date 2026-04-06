//+------------------------------------------------------------------+
//| ArpaBox_Indicator_v1.mq5                                         |
//| Arpa Box v1 — Box Engine + Bubble Engine + MA 500                |
//| Translated from Pine Script ArpaBox_Indicator_v1.pine            |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property link      ""
#property version   "1.00"
#property indicator_chart_window
#property indicator_buffers 2
#property indicator_plots   1

#property indicator_label1  "MA500"
#property indicator_type1   DRAW_LINE
#property indicator_color1  clrWhite
#property indicator_style1  STYLE_SOLID
#property indicator_width1  2

// ============================================================================
// INPUTS
// ============================================================================

// ── Box Engine ──────────────────────────────────────────────────────────────
input group "▸ Box Engine"
input bool   InpBxEnabled       = true;           // Activar
input int    InpBxLookback      = 1;              // Swing Lookback
input double InpBxConfirmRatio  = 0.50;           // Confirm Ratio
input double InpBxBreakoutBuf   = 0.0;            // Breakout Buffer (pts)
input double InpBxMinHeight     = 0.0;            // Min Box Height (pts)
input int    InpBxMaxBuildBars  = 200;            // Max Build Bars
input bool   InpBxAllowDiscard  = false;          // Permitir descarte
input bool   InpBxShowDiscarded = false;          // Mostrar descartadas
input bool   InpBxShowLabels    = false;          // Labels
input bool   InpBxShow50        = true;           // Línea 50%
input color  InpBxBuildColor    = C'128,0,128';   // BUILDING
input color  InpBxConfirmColor  = C'0,0,200';     // CONFIRMED
input color  InpBxBrokenColor   = clrGray;        // BROKEN
input color  InpBxDiscardColor  = clrRed;         // DISCARDED
input color  InpBx50Color       = clrYellow;      // Color línea 50%

// ── Bubble Engine ───────────────────────────────────────────────────────────
input group "▸ Bubble Engine"
input bool   InpBbEnabled       = true;           // Activar
input int    InpBbLookback      = 1;              // Swing Lookback
input double InpBbConfirmRatio  = 0.50;           // Confirm Ratio
input double InpBbBreakoutBuf   = 0.0;            // Breakout Buffer (pts)
input double InpBbMinHeight     = 0.0;            // Min Bubble Height
input int    InpBbMaxBuildBars  = 30;             // Max Build Bars
input bool   InpBbAutoConfirm   = true;           // Auto-confirmar
input bool   InpBbShowLabels    = false;          // Labels
input bool   InpBbShow50        = true;           // Línea 50%
input color  InpBbBuildColor    = C'128,0,128';   // BUILDING
input color  InpBbConfirmColor  = C'0,0,200';     // CONFIRMED
input color  InpBbBrokenColor   = clrGray;        // BROKEN
input color  InpBb50Color       = clrWhite;       // Color línea 50%

// ── General ─────────────────────────────────────────────────────────────────
input group "▸ General"
input bool   InpShowMA500       = true;           // MA 500
input int    InpMaxBars          = 5000;           // Max barras a procesar (0 = todas)

// ============================================================================
// CONSTANTS
// ============================================================================
#define PHASE_NONE      0
#define PHASE_BUILDING  1
#define PHASE_CONFIRMED 2
#define DIR_UP          1
#define DIR_DOWN       -1

// ============================================================================
// BUFFERS
// ============================================================================
double MA500Buffer[];
double MA500Aux[];  // auxiliary for internal calc

// ============================================================================
// BOX ENGINE — STATE
// ============================================================================
int    bx_phase      = PHASE_NONE;
int    bx_dir        = 0;
double bx_top        = 0;
double bx_bottom     = 0;
double bx_anchor     = 0;
double bx_extreme    = 0;
int    bx_extremeIdx = 0;
double bx_confirmLvl = 0;
double bx_retrace    = 0;
int    bx_retraceIdx = 0;
int    bx_startIdx   = 0;
int    bx_buildBars  = 0;
int    bx_barsSince  = 0;
bool   bx_locked     = false;
string bx_boxName    = "";
string bx_midName    = "";
int    bx_boxCount   = 0;

// ============================================================================
// BUBBLE ENGINE — STATE
// ============================================================================
int    bb_phase          = PHASE_NONE;
int    bb_dir            = 0;
double bb_top            = 0;
double bb_bottom         = 0;
double bb_anchor         = 0;
double bb_extreme        = 0;
int    bb_extremeIdx     = 0;
double bb_confirmLvl     = 0;
double bb_retrace        = 0;
int    bb_retraceIdx     = 0;
int    bb_startIdx       = 0;
int    bb_buildBars      = 0;
int    bb_barsSince      = 0;
bool   bb_locked         = false;
double bb_deepRetrace    = 0;
int    bb_deepRetraceIdx = 0;
string bb_boxName        = "";
string bb_midName        = "";
int    bb_boxCount       = 0;
bool   bb_hasDeepRetrace = false;

// Tracking for "na" equivalent
bool bx_hasRetrace    = false;
bool bx_hasExtreme    = false;
bool bb_hasRetrace    = false;

// Pre-calculated colors (set in OnInit)
color g_bxBuildBg, g_bxBuildBrd, g_bxConfBg, g_bxConfBrd;
color g_bxBrokenBg, g_bxBrokenBrd, g_bxDiscBg, g_bxDiscBrd;
color g_bbBuildBg, g_bbBuildBrd, g_bbConfBg, g_bbConfBrd;
color g_bbBrokenBg, g_bbBrokenBrd;

// ============================================================================
// INITIALIZATION
// ============================================================================
int OnInit()
{
   SetIndexBuffer(0, MA500Buffer, INDICATOR_DATA);
   SetIndexBuffer(1, MA500Aux,    INDICATOR_CALCULATIONS);

   PlotIndexSetString(0, PLOT_LABEL, "MA500");
   PlotIndexSetInteger(0, PLOT_DRAW_BEGIN, 500);

   IndicatorSetString(INDICATOR_SHORTNAME, "ArpaBox v1");
   IndicatorSetInteger(INDICATOR_DIGITS, _Digits);

   // Pre-calculate colors
   g_bxBuildBg   = ApplyAlpha(InpBxBuildColor, 75);
   g_bxBuildBrd  = ApplyAlpha(InpBxBuildColor, 30);
   g_bxConfBg    = ApplyAlpha(InpBxConfirmColor, 70);
   g_bxConfBrd   = ApplyAlpha(InpBxConfirmColor, 20);
   g_bxBrokenBg  = ApplyAlpha(InpBxBrokenColor, 80);
   g_bxBrokenBrd = ApplyAlpha(clrGray, 40);
   g_bxDiscBg    = ApplyAlpha(InpBxDiscardColor, 85);
   g_bxDiscBrd   = ApplyAlpha(clrRed, 50);
   g_bbBuildBg   = ApplyAlpha(InpBbBuildColor, 85);
   g_bbBuildBrd  = ApplyAlpha(InpBbBuildColor, 50);
   g_bbConfBg    = ApplyAlpha(InpBbConfirmColor, 80);
   g_bbConfBrd   = ApplyAlpha(InpBbConfirmColor, 40);
   g_bbBrokenBg  = ApplyAlpha(InpBbBrokenColor, 90);
   g_bbBrokenBrd = ApplyAlpha(clrGray, 70);

   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, "ABX_");
   ObjectsDeleteAll(0, "ABB_");
}

// ============================================================================
// PURE FUNCTIONS
// ============================================================================

bool IsSwingLow(const double &low[], int idx, int lb, int total)
{
   if(idx - lb < 0 || idx + lb >= total) return false;
   double pivotLow = low[idx];
   for(int j = idx - lb; j <= idx + lb; j++)
   {
      if(j == idx) continue;
      if(low[j] < pivotLow) return false;
   }
   return true;
}

bool IsSwingHigh(const double &high[], int idx, int lb, int total)
{
   if(idx - lb < 0 || idx + lb >= total) return false;
   double pivotHigh = high[idx];
   for(int j = idx - lb; j <= idx + lb; j++)
   {
      if(j == idx) continue;
      if(high[j] > pivotHigh) return false;
   }
   return true;
}

double CalcConfirmLevel(double bTop, double bBottom, int dir, double ratio)
{
   double h = bTop - bBottom;
   if(dir == DIR_UP)
      return bTop - h * ratio;
   else
      return bBottom + h * ratio;
}

//+------------------------------------------------------------------+
// Color helpers: apply transparency
//+------------------------------------------------------------------+
color ApplyAlpha(color clr, int alpha)
{
   // MQL5 doesn't support transparency on rectangles the same way.
   // We'll use the color directly, adjusting brightness for "alpha" effect.
   int r = (int)((clr & 0xFF)       * (255 - alpha) / 255);
   int g = (int)(((clr >> 8) & 0xFF) * (255 - alpha) / 255);
   int b = (int)(((clr >> 16) & 0xFF) * (255 - alpha) / 255);
   return (color)((b << 16) | (g << 8) | r);
}

//+------------------------------------------------------------------+
// Drawing helpers
//+------------------------------------------------------------------+
void CreateOrUpdateBox(string name, datetime t1, double price1,
                       datetime t2, double price2,
                       color bgCol, color brdCol, int width = 1)
{
   if(ObjectFind(0, name) < 0)
   {
      ObjectCreate(0, name, OBJ_RECTANGLE, 0, t1, price1, t2, price2);
      ObjectSetInteger(0, name, OBJPROP_FILL, true);
      ObjectSetInteger(0, name, OBJPROP_BACK, true);
      ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
      ObjectSetInteger(0, name, OBJPROP_STYLE, STYLE_SOLID);
      ObjectSetInteger(0, name, OBJPROP_WIDTH, width);
      ObjectSetInteger(0, name, OBJPROP_COLOR, brdCol);
      ObjectSetInteger(0, name, OBJPROP_BGCOLOR, bgCol);
      return;
   }
   ObjectSetInteger(0, name, OBJPROP_TIME, 0, t1);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, price1);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, price2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, brdCol);
   ObjectSetInteger(0, name, OBJPROP_BGCOLOR, bgCol);
}

void CreateOrUpdateLine(string name, datetime t1, double price1,
                        datetime t2, double price2,
                        color clr, ENUM_LINE_STYLE style = STYLE_DASH, int width = 1)
{
   if(ObjectFind(0, name) < 0)
   {
      ObjectCreate(0, name, OBJ_TREND, 0, t1, price1, t2, price2);
      ObjectSetInteger(0, name, OBJPROP_RAY_RIGHT, false);
      ObjectSetInteger(0, name, OBJPROP_RAY_LEFT, false);
      ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
      ObjectSetInteger(0, name, OBJPROP_BACK, true);
      ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
      ObjectSetInteger(0, name, OBJPROP_STYLE, style);
      ObjectSetInteger(0, name, OBJPROP_WIDTH, width);
      return;
   }
   ObjectSetInteger(0, name, OBJPROP_TIME, 0, t1);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, price1);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, price2);
}

void CreateLabel(string name, datetime t, double price, string text,
                 color clr, ENUM_ANCHOR_POINT anchor = ANCHOR_LOWER)
{
   if(ObjectFind(0, name) >= 0) ObjectDelete(0, name);
   ObjectCreate(0, name, OBJ_TEXT, 0, t, price);
   ObjectSetString(0, name, OBJPROP_TEXT, text);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_FONTSIZE, 7);
   ObjectSetInteger(0, name, OBJPROP_ANCHOR, anchor);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void DeleteObject(string name)
{
   if(ObjectFind(0, name) >= 0)
      ObjectDelete(0, name);
}

// ============================================================================
// MAIN CALCULATION
// ============================================================================
int OnCalculate(const int rates_total,
                const int prev_calculated,
                const datetime &time[],
                const double &open[],
                const double &high[],
                const double &low[],
                const double &close[],
                const long &tick_volume[],
                const long &volume[],
                const int &spread[])
{
   if(rates_total < 500) return 0;

   // --- MA 500 (running sum — O(1) per bar) ---
   if(InpShowMA500)
   {
      if(prev_calculated <= 500)
      {
         ArrayInitialize(MA500Buffer, EMPTY_VALUE);
         if(rates_total >= 500)
         {
            double sum = 0;
            for(int j = 0; j < 500; j++) sum += close[j];
            MA500Buffer[499] = sum / 500.0;
            for(int i = 500; i < rates_total; i++)
               MA500Buffer[i] = MA500Buffer[i-1] + (close[i] - close[i-500]) / 500.0;
         }
      }
      else
      {
         for(int i = prev_calculated - 1; i < rates_total; i++)
            MA500Buffer[i] = MA500Buffer[i-1] + (close[i] - close[i-500]) / 500.0;
      }
   }
   else
   {
      if(prev_calculated == 0) ArrayInitialize(MA500Buffer, EMPTY_VALUE);
   }

   // --- Determine processing range ---
   int begin = (prev_calculated > 0) ? prev_calculated - 1 : 0;
   // On first run, reset state and limit to recent bars
   if(prev_calculated == 0)
   {
      bx_phase = PHASE_NONE;
      bb_phase = PHASE_NONE;
      bx_boxCount = 0;
      bb_boxCount = 0;
      bx_hasRetrace = false;
      bx_hasExtreme = false;
      bb_hasRetrace = false;
      bb_hasDeepRetrace = false;
      ObjectsDeleteAll(0, "ABX_");
      ObjectsDeleteAll(0, "ABB_");
      if(InpMaxBars > 0 && rates_total > InpMaxBars)
         begin = rates_total - InpMaxBars;
   }

   for(int i = begin; i < rates_total; i++)
   {
      // Only process confirmed bars (skip the last forming bar)
      if(i == rates_total - 1) break;

      int lb;
      datetime barTime = time[i];

      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      //  BOX ENGINE
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      if(InpBxEnabled)
      {
         lb = InpBxLookback;

         // ── A) PHASE_NONE → buscar anchor ──
         if(bx_phase == PHASE_NONE)
         {
            bool foundLow  = IsSwingLow(low, i - lb, lb, rates_total);
            bool foundHigh = IsSwingHigh(high, i - lb, lb, rates_total);

            if(foundLow && !foundHigh && i >= lb * 2)
            {
               double aP    = low[i - lb];
               datetime aI  = time[i - lb];
               bx_phase     = PHASE_BUILDING;
               bx_dir       = DIR_UP;
               bx_anchor    = aP;
               bx_startIdx  = (int)aI;
               bx_buildBars = 0;
               bx_barsSince = 0;
               bx_locked    = false;
               bx_hasRetrace = false;
               bx_bottom    = aP;
               bx_top       = aP;
               bx_extreme   = aP;
               bx_extremeIdx = (int)aI;
               bx_hasExtreme = true;
               bx_confirmLvl = CalcConfirmLevel(aP, aP, DIR_UP, InpBxConfirmRatio);
            }
            else if(foundHigh && !foundLow && i >= lb * 2)
            {
               double aP    = high[i - lb];
               datetime aI  = time[i - lb];
               bx_phase     = PHASE_BUILDING;
               bx_dir       = DIR_DOWN;
               bx_anchor    = aP;
               bx_startIdx  = (int)aI;
               bx_buildBars = 0;
               bx_barsSince = 0;
               bx_locked    = false;
               bx_hasRetrace = false;
               bx_top       = aP;
               bx_bottom    = aP;
               bx_extreme   = aP;
               bx_extremeIdx = (int)aI;
               bx_hasExtreme = true;
               bx_confirmLvl = CalcConfirmLevel(aP, aP, DIR_DOWN, InpBxConfirmRatio);
            }
         }
         // ── B) BUILDING ──
         else if(bx_phase == PHASE_BUILDING)
         {
            bx_buildBars++;

            bool bxNewExt = false;
            if(bx_dir == DIR_UP)
            {
               if(high[i] > bx_top)
               {
                  bx_top        = high[i];
                  bx_extreme    = high[i];
                  bx_extremeIdx = (int)barTime;
                  bx_hasExtreme = true;
                  bxNewExt      = true;
               }
            }
            else
            {
               if(low[i] < bx_bottom)
               {
                  bx_bottom     = low[i];
                  bx_extreme    = low[i];
                  bx_extremeIdx = (int)barTime;
                  bx_hasExtreme = true;
                  bxNewExt      = true;
               }
            }

            if(bxNewExt)
            {
               bx_barsSince = 0;
               bx_locked    = false;
            }
            else
            {
               bx_barsSince++;
            }

            if(!bx_locked && bx_barsSince >= lb)
               bx_locked = true;

            double bxBoxH = bx_top - bx_bottom;
            if(bx_locked && bxBoxH >= InpBxMinHeight)
            {
               bx_confirmLvl = CalcConfirmLevel(bx_top, bx_bottom, bx_dir, InpBxConfirmRatio);
               bool bxConf = false;
               if(bx_dir == DIR_UP)
                  bxConf = (low[i] <= bx_confirmLvl);
               else
                  bxConf = (high[i] >= bx_confirmLvl);

               if(bxConf)
               {
                  bx_phase = PHASE_CONFIRMED;
                  if(bx_dir == DIR_UP)
                  {
                     bx_retrace    = low[i];
                     bx_retraceIdx = (int)barTime;
                  }
                  else
                  {
                     bx_retrace    = high[i];
                     bx_retraceIdx = (int)barTime;
                  }
                  bx_hasRetrace = true;
               }
            }

            // Discard safety
            if(InpBxAllowDiscard && bx_buildBars > InpBxMaxBuildBars && bx_phase == PHASE_BUILDING)
            {
               if(bx_boxName != "")
               {
                  if(InpBxShowDiscarded)
                  {
                     CreateOrUpdateBox(bx_boxName, (datetime)bx_startIdx, bx_top,
                                       barTime, bx_bottom,
                                       g_bxDiscBg,
                                       g_bxDiscBrd);
                     if(InpBxShowLabels)
                     {
                        bx_boxCount++;
                        string lblName = "ABX_lbl_" + IntegerToString(bx_boxCount);
                        double lblPrice = (bx_dir == DIR_UP) ? bx_top : bx_bottom;
                        CreateLabel(lblName, barTime, lblPrice, "DISC", clrRed,
                                    (bx_dir == DIR_UP) ? ANCHOR_LOWER : ANCHOR_UPPER);
                     }
                  }
                  else
                  {
                     DeleteObject(bx_boxName);
                  }
               }
               if(bx_midName != "" && !InpBxShowDiscarded)
                  DeleteObject(bx_midName);

               bx_boxName = "";
               bx_midName = "";
               bx_phase   = PHASE_NONE;
            }

            // Draw
            if(bx_phase != PHASE_NONE)
            {
               color bxCol = (bx_phase == PHASE_BUILDING) ? g_bxBuildBg : g_bxConfBg;
               color bxBrd = (bx_phase == PHASE_BUILDING) ? g_bxBuildBrd : g_bxConfBrd;

               if(bx_boxName == "")
               {
                  bx_boxCount++;
                  bx_boxName = "ABX_box_" + IntegerToString(bx_boxCount);
                  bx_midName = "ABX_mid_" + IntegerToString(bx_boxCount);
               }

               CreateOrUpdateBox(bx_boxName, (datetime)bx_startIdx, bx_top,
                                 barTime, bx_bottom, bxCol, bxBrd);

               if(InpBxShow50)
               {
                  double bxMid = bx_bottom + (bx_top - bx_bottom) * 0.5;
                  CreateOrUpdateLine(bx_midName, (datetime)bx_startIdx, bxMid,
                                     barTime, bxMid, InpBx50Color, STYLE_DASH);
               }
            }
         }
         // ── C) CONFIRMED ──
         else if(bx_phase == PHASE_CONFIRMED)
         {
            if(bx_dir == DIR_UP)
            {
               if(!bx_hasRetrace || low[i] < bx_retrace)
               {
                  bx_retrace    = low[i];
                  bx_retraceIdx = (int)barTime;
                  bx_hasRetrace = true;
               }
            }
            else
            {
               if(!bx_hasRetrace || high[i] > bx_retrace)
               {
                  bx_retrace    = high[i];
                  bx_retraceIdx = (int)barTime;
                  bx_hasRetrace = true;
               }
            }

            int bxBreak = 0;
            double bxBuf = InpBxBreakoutBuf;
            if(bx_dir == DIR_UP)
            {
               if(close[i] > (bx_top + bxBuf))
                  bxBreak = 1;
               else if(close[i] < (bx_bottom - bxBuf))
                  bxBreak = -1;
            }
            else
            {
               if(close[i] < (bx_bottom - bxBuf))
                  bxBreak = 1;
               else if(close[i] > (bx_top + bxBuf))
                  bxBreak = -1;
            }

            if(bxBreak != 0)
            {
               // Mark as broken
               if(bx_boxName != "")
               {
                  CreateOrUpdateBox(bx_boxName, (datetime)bx_startIdx, bx_top,
                                    barTime, bx_bottom,
                                    g_bxBrokenBg,
                                    g_bxBrokenBrd);
               }

               if(InpBxShowLabels && bx_boxName != "")
               {
                  bx_boxCount++;
                  string lblN = "ABX_lbl_" + IntegerToString(bx_boxCount);
                  string dirTxt = (bx_dir == DIR_UP) ? "UP" : "DN";
                  string htTxt = DoubleToString(bx_top - bx_bottom, _Digits);
                  double lblP = (bx_dir == DIR_UP) ? bx_top : bx_bottom;
                  CreateLabel(lblN, barTime, lblP, dirTxt + "|H:" + htTxt, clrWhite,
                              (bx_dir == DIR_UP) ? ANCHOR_LOWER : ANCHOR_UPPER);
               }

               // Start new box from retrace/extreme
               string oldBoxName = bx_boxName;
               string oldMidName = bx_midName;
               bx_boxName = "";
               bx_midName = "";

               if(bxBreak == 1) // Trend continuation
               {
                  if(bx_dir == DIR_UP)
                  {
                     double rP = bx_hasRetrace ? bx_retrace : bx_bottom;
                     datetime rI = bx_hasRetrace ? (datetime)bx_retraceIdx : barTime;
                     bx_phase     = PHASE_BUILDING;
                     bx_dir       = DIR_UP;
                     bx_anchor    = rP;
                     bx_startIdx  = (int)rI;
                     bx_buildBars = 0;
                     bx_barsSince = 0;
                     bx_locked    = false;
                     bx_hasRetrace = false;
                     bx_bottom    = rP;
                     bx_top       = high[i];
                     bx_extreme   = high[i];
                     bx_extremeIdx = (int)barTime;
                  }
                  else
                  {
                     double rP = bx_hasRetrace ? bx_retrace : bx_top;
                     datetime rI = bx_hasRetrace ? (datetime)bx_retraceIdx : barTime;
                     bx_phase     = PHASE_BUILDING;
                     bx_dir       = DIR_DOWN;
                     bx_anchor    = rP;
                     bx_startIdx  = (int)rI;
                     bx_buildBars = 0;
                     bx_barsSince = 0;
                     bx_locked    = false;
                     bx_hasRetrace = false;
                     bx_top       = rP;
                     bx_bottom    = low[i];
                     bx_extreme   = low[i];
                     bx_extremeIdx = (int)barTime;
                  }
               }
               else // Reversal
               {
                  if(bx_dir == DIR_UP)
                  {
                     datetime eI = bx_hasExtreme ? (datetime)bx_extremeIdx : barTime;
                     bx_phase     = PHASE_BUILDING;
                     bx_dir       = DIR_DOWN;
                     bx_anchor    = bx_top;
                     bx_startIdx  = (int)eI;
                     bx_buildBars = 0;
                     bx_barsSince = 0;
                     bx_locked    = false;
                     bx_hasRetrace = false;
                     bx_bottom    = low[i];
                     bx_extreme   = low[i];
                     bx_extremeIdx = (int)barTime;
                  }
                  else
                  {
                     datetime eI = bx_hasExtreme ? (datetime)bx_extremeIdx : barTime;
                     bx_phase     = PHASE_BUILDING;
                     bx_dir       = DIR_UP;
                     bx_anchor    = bx_bottom;
                     bx_startIdx  = (int)eI;
                     bx_buildBars = 0;
                     bx_barsSince = 0;
                     bx_locked    = false;
                     bx_hasRetrace = false;
                     bx_top       = high[i];
                     bx_extreme   = high[i];
                     bx_extremeIdx = (int)barTime;
                  }
               }

               bx_confirmLvl = CalcConfirmLevel(bx_top, bx_bottom, bx_dir, InpBxConfirmRatio);
            }

            // Draw confirmed/building box
            color bxCol2 = (bx_phase == PHASE_BUILDING) ? g_bxBuildBg : g_bxConfBg;
            color bxBrd2 = (bx_phase == PHASE_BUILDING) ? g_bxBuildBrd : g_bxConfBrd;

            if(bx_boxName == "")
            {
               bx_boxCount++;
               bx_boxName = "ABX_box_" + IntegerToString(bx_boxCount);
               bx_midName = "ABX_mid_" + IntegerToString(bx_boxCount);
            }

            CreateOrUpdateBox(bx_boxName, (datetime)bx_startIdx, bx_top,
                              barTime, bx_bottom, bxCol2, bxBrd2);

            if(InpBxShow50)
            {
               double bxMid2 = bx_bottom + (bx_top - bx_bottom) * 0.5;
               CreateOrUpdateLine(bx_midName, (datetime)bx_startIdx, bxMid2,
                                  barTime, bxMid2, InpBx50Color, STYLE_DASH);
            }
         }
      } // end Box Engine

      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      //  BUBBLE ENGINE — Lock-Break
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      if(InpBbEnabled)
      {
         lb = InpBbLookback;

         // ── A) PHASE_NONE → buscar anchor ──
         if(bb_phase == PHASE_NONE)
         {
            bool foundLow  = IsSwingLow(low, i - lb, lb, rates_total);
            bool foundHigh = IsSwingHigh(high, i - lb, lb, rates_total);

            if(foundLow && !foundHigh && i >= lb * 2)
            {
               double aP    = low[i - lb];
               datetime aI  = time[i - lb];
               bb_phase     = PHASE_BUILDING;
               bb_dir       = DIR_UP;
               bb_anchor    = aP;
               bb_startIdx  = (int)aI;
               bb_buildBars = 0;
               bb_barsSince = 0;
               bb_locked    = false;
               bb_hasDeepRetrace = false;
               bb_hasRetrace = false;
               bb_bottom    = aP;
               bb_top       = aP;
               bb_extreme   = aP;
               bb_extremeIdx = (int)aI;
               bb_confirmLvl = CalcConfirmLevel(aP, aP, DIR_UP, InpBbConfirmRatio);
            }
            else if(foundHigh && !foundLow && i >= lb * 2)
            {
               double aP    = high[i - lb];
               datetime aI  = time[i - lb];
               bb_phase     = PHASE_BUILDING;
               bb_dir       = DIR_DOWN;
               bb_anchor    = aP;
               bb_startIdx  = (int)aI;
               bb_buildBars = 0;
               bb_barsSince = 0;
               bb_locked    = false;
               bb_hasDeepRetrace = false;
               bb_hasRetrace = false;
               bb_top       = aP;
               bb_bottom    = aP;
               bb_extreme   = aP;
               bb_extremeIdx = (int)aI;
               bb_confirmLvl = CalcConfirmLevel(aP, aP, DIR_DOWN, InpBbConfirmRatio);
            }
         }
         // ── B) BUILDING — con lock-break ──
         else if(bb_phase == PHASE_BUILDING)
         {
            bb_buildBars++;

            if(!bb_locked)
            {
               // ╌╌ DESBLOQUEADO: expandir extremo ╌╌
               bool bbNewExt = false;
               if(bb_dir == DIR_UP)
               {
                  if(high[i] > bb_top)
                  {
                     bb_top        = high[i];
                     bb_extreme    = high[i];
                     bb_extremeIdx = (int)barTime;
                     bbNewExt      = true;
                  }
               }
               else
               {
                  if(low[i] < bb_bottom)
                  {
                     bb_bottom     = low[i];
                     bb_extreme    = low[i];
                     bb_extremeIdx = (int)barTime;
                     bbNewExt      = true;
                  }
               }

               if(bbNewExt)
               {
                  bb_hasDeepRetrace = false;
                  bb_barsSince      = 0;
               }
               else
               {
                  bb_barsSince++;
                  // Track deep retrace
                  if(bb_dir == DIR_UP)
                  {
                     if(!bb_hasDeepRetrace || low[i] < bb_deepRetrace)
                     {
                        bb_deepRetrace    = low[i];
                        bb_deepRetraceIdx = (int)barTime;
                        bb_hasDeepRetrace = true;
                     }
                  }
                  else
                  {
                     if(!bb_hasDeepRetrace || high[i] > bb_deepRetrace)
                     {
                        bb_deepRetrace    = high[i];
                        bb_deepRetraceIdx = (int)barTime;
                        bb_hasDeepRetrace = true;
                     }
                  }
               }

               // Lock check
               if(bb_barsSince >= lb)
               {
                  bb_locked     = true;
                  bb_confirmLvl = CalcConfirmLevel(bb_top, bb_bottom, bb_dir, InpBbConfirmRatio);
               }
            }
            else
            {
               // ╌╌ BLOQUEADO: dimensiones congeladas ╌╌
               // Acumular deepRetrace
               if(bb_dir == DIR_UP)
               {
                  if(!bb_hasDeepRetrace || low[i] < bb_deepRetrace)
                  {
                     bb_deepRetrace    = low[i];
                     bb_deepRetraceIdx = (int)barTime;
                     bb_hasDeepRetrace = true;
                  }
               }
               else
               {
                  if(!bb_hasDeepRetrace || high[i] > bb_deepRetrace)
                  {
                     bb_deepRetrace    = high[i];
                     bb_deepRetraceIdx = (int)barTime;
                     bb_hasDeepRetrace = true;
                  }
               }

               bool bbLB = false; // flag lock-break

               // Lock-break CONTINUACIÓN: nuevo extremo más allá del lock
               if(bb_dir == DIR_UP && high[i] > bb_top)
               {
                  bbLB = true;
                  if(bb_boxName != "")
                  {
                     CreateOrUpdateBox(bb_boxName, (datetime)bb_startIdx, bb_top,
                                       barTime, bb_bottom,
                                       g_bbBrokenBg,
                                       g_bbBrokenBrd);
                  }
                  bb_boxName = "";
                  bb_midName = "";

                  if(InpBbShowLabels)
                  {
                     bb_boxCount++;
                     CreateLabel("ABB_lbl_" + IntegerToString(bb_boxCount),
                                 barTime, bb_top, "LB↑", clrTeal, ANCHOR_LOWER);
                  }

                  double rP = bb_hasDeepRetrace ? bb_deepRetrace : low[i];
                  datetime rI = bb_hasDeepRetrace ? (datetime)bb_deepRetraceIdx : barTime;
                  bb_phase     = PHASE_BUILDING;
                  bb_dir       = DIR_UP;
                  bb_anchor    = rP;
                  bb_startIdx  = (int)rI;
                  bb_buildBars = 0;
                  bb_barsSince = 0;
                  bb_locked    = false;
                  bb_hasDeepRetrace = false;
                  bb_hasRetrace = false;
                  bb_bottom    = rP;
                  bb_top       = high[i];
                  bb_extreme   = high[i];
                  bb_extremeIdx = (int)barTime;
                  bb_confirmLvl = CalcConfirmLevel(high[i], rP, DIR_UP, InpBbConfirmRatio);
               }
               else if(bb_dir == DIR_DOWN && low[i] < bb_bottom)
               {
                  bbLB = true;
                  if(bb_boxName != "")
                  {
                     CreateOrUpdateBox(bb_boxName, (datetime)bb_startIdx, bb_top,
                                       barTime, bb_bottom,
                                       g_bbBrokenBg,
                                       g_bbBrokenBrd);
                  }
                  bb_boxName = "";
                  bb_midName = "";

                  if(InpBbShowLabels)
                  {
                     bb_boxCount++;
                     CreateLabel("ABB_lbl_" + IntegerToString(bb_boxCount),
                                 barTime, bb_bottom, "LB↓", clrTeal, ANCHOR_UPPER);
                  }

                  double rP = bb_hasDeepRetrace ? bb_deepRetrace : high[i];
                  datetime rI = bb_hasDeepRetrace ? (datetime)bb_deepRetraceIdx : barTime;
                  bb_phase     = PHASE_BUILDING;
                  bb_dir       = DIR_DOWN;
                  bb_anchor    = rP;
                  bb_startIdx  = (int)rI;
                  bb_buildBars = 0;
                  bb_barsSince = 0;
                  bb_locked    = false;
                  bb_hasDeepRetrace = false;
                  bb_hasRetrace = false;
                  bb_top       = rP;
                  bb_bottom    = low[i];
                  bb_extreme   = low[i];
                  bb_extremeIdx = (int)barTime;
                  bb_confirmLvl = CalcConfirmLevel(rP, low[i], DIR_DOWN, InpBbConfirmRatio);
               }

               // Lock-break FALLO: cierre al lado contrario
               if(!bbLB)
               {
                  double bbBuf = InpBbBreakoutBuf;
                  if(bb_dir == DIR_UP && close[i] < (bb_bottom - bbBuf))
                  {
                     bbLB = true;
                     if(bb_boxName != "")
                     {
                        CreateOrUpdateBox(bb_boxName, (datetime)bb_startIdx, bb_top,
                                          barTime, bb_bottom,
                                          g_bbBrokenBg,
                                          g_bbBrokenBrd);
                     }
                     bb_boxName = "";
                     bb_midName = "";

                     if(InpBbShowLabels)
                     {
                        bb_boxCount++;
                        CreateLabel("ABB_lbl_" + IntegerToString(bb_boxCount),
                                    barTime, bb_bottom, "LBF↓", clrOrange, ANCHOR_UPPER);
                     }

                     datetime eI = (datetime)bb_extremeIdx;
                     bb_phase     = PHASE_BUILDING;
                     bb_dir       = DIR_DOWN;
                     bb_anchor    = bb_top;
                     bb_startIdx  = (int)eI;
                     bb_buildBars = 0;
                     bb_barsSince = 0;
                     bb_locked    = false;
                     bb_hasDeepRetrace = false;
                     bb_hasRetrace = false;
                     bb_bottom    = low[i];
                     bb_extreme   = low[i];
                     bb_extremeIdx = (int)barTime;
                     bb_confirmLvl = CalcConfirmLevel(bb_top, low[i], DIR_DOWN, InpBbConfirmRatio);
                  }
                  else if(bb_dir == DIR_DOWN && close[i] > (bb_top + bbBuf))
                  {
                     bbLB = true;
                     if(bb_boxName != "")
                     {
                        CreateOrUpdateBox(bb_boxName, (datetime)bb_startIdx, bb_top,
                                          barTime, bb_bottom,
                                          g_bbBrokenBg,
                                          g_bbBrokenBrd);
                     }
                     bb_boxName = "";
                     bb_midName = "";

                     if(InpBbShowLabels)
                     {
                        bb_boxCount++;
                        CreateLabel("ABB_lbl_" + IntegerToString(bb_boxCount),
                                    barTime, bb_top, "LBF↑", clrOrange, ANCHOR_LOWER);
                     }

                     datetime eI = (datetime)bb_extremeIdx;
                     bb_phase     = PHASE_BUILDING;
                     bb_dir       = DIR_UP;
                     bb_anchor    = bb_bottom;
                     bb_startIdx  = (int)eI;
                     bb_buildBars = 0;
                     bb_barsSince = 0;
                     bb_locked    = false;
                     bb_hasDeepRetrace = false;
                     bb_hasRetrace = false;
                     bb_top       = high[i];
                     bb_extreme   = high[i];
                     bb_extremeIdx = (int)barTime;
                     bb_confirmLvl = CalcConfirmLevel(high[i], bb_bottom, DIR_UP, InpBbConfirmRatio);
                  }
               }

               // Check confirmation (if still building and locked, not lock-broken)
               if(!bbLB && bb_locked)
               {
                  double bbBoxH = bb_top - bb_bottom;
                  if(bbBoxH >= InpBbMinHeight)
                  {
                     bool bbConf = false;
                     if(bb_dir == DIR_UP)
                        bbConf = (low[i] <= bb_confirmLvl);
                     else
                        bbConf = (high[i] >= bb_confirmLvl);

                     if(bbConf)
                     {
                        bb_phase = PHASE_CONFIRMED;
                        if(bb_dir == DIR_UP)
                        {
                           bb_retrace    = low[i];
                           bb_retraceIdx = (int)barTime;
                        }
                        else
                        {
                           bb_retrace    = high[i];
                           bb_retraceIdx = (int)barTime;
                        }
                        bb_hasRetrace = true;
                     }
                  }
               }
            }

            // Auto-confirm
            if(InpBbAutoConfirm && bb_buildBars > InpBbMaxBuildBars && bb_phase == PHASE_BUILDING)
            {
               bb_phase = PHASE_CONFIRMED;
               if(bb_dir == DIR_UP)
               {
                  bb_retrace    = low[i];
                  bb_retraceIdx = (int)barTime;
               }
               else
               {
                  bb_retrace    = high[i];
                  bb_retraceIdx = (int)barTime;
               }
               bb_hasRetrace = true;
            }

            // Draw
            if(bb_phase != PHASE_NONE)
            {
               color bbCol = (bb_phase == PHASE_BUILDING) ? g_bbBuildBg : g_bbConfBg;
               color bbBrd = (bb_phase == PHASE_BUILDING) ? g_bbBuildBrd : g_bbConfBrd;

               if(bb_boxName == "")
               {
                  bb_boxCount++;
                  bb_boxName = "ABB_box_" + IntegerToString(bb_boxCount);
                  bb_midName = "ABB_mid_" + IntegerToString(bb_boxCount);
               }

               CreateOrUpdateBox(bb_boxName, (datetime)bb_startIdx, bb_top,
                                 barTime, bb_bottom, bbCol, bbBrd);

               if(InpBbShow50)
               {
                  double bbMid = bb_bottom + (bb_top - bb_bottom) * 0.5;
                  CreateOrUpdateLine(bb_midName, (datetime)bb_startIdx, bbMid,
                                     barTime, bbMid, InpBb50Color, STYLE_DOT);
               }
            }
         }
         // ── C) CONFIRMED (Bubble) ──
         else if(bb_phase == PHASE_CONFIRMED)
         {
            // Track retrace
            if(bb_dir == DIR_UP)
            {
               if(!bb_hasRetrace || low[i] < bb_retrace)
               {
                  bb_retrace    = low[i];
                  bb_retraceIdx = (int)barTime;
                  bb_hasRetrace = true;
               }
            }
            else
            {
               if(!bb_hasRetrace || high[i] > bb_retrace)
               {
                  bb_retrace    = high[i];
                  bb_retraceIdx = (int)barTime;
                  bb_hasRetrace = true;
               }
            }

            // Check breakout
            int bbBreak = 0;
            double bbBuf = InpBbBreakoutBuf;
            if(bb_dir == DIR_UP)
            {
               if(close[i] > (bb_top + bbBuf))
                  bbBreak = 1;
               else if(close[i] < (bb_bottom - bbBuf))
                  bbBreak = -1;
            }
            else
            {
               if(close[i] < (bb_bottom - bbBuf))
                  bbBreak = 1;
               else if(close[i] > (bb_top + bbBuf))
                  bbBreak = -1;
            }

            if(bbBreak != 0)
            {
               // Mark broken
               if(bb_boxName != "")
               {
                  CreateOrUpdateBox(bb_boxName, (datetime)bb_startIdx, bb_top,
                                    barTime, bb_bottom,
                                    g_bbBrokenBg,
                                    g_bbBrokenBrd);
               }
               bb_boxName = "";
               bb_midName = "";

               // Start new bubble
               if(bbBreak == 1)
               {
                  if(bb_dir == DIR_UP)
                  {
                     double rP = bb_hasRetrace ? bb_retrace : bb_bottom;
                     datetime rI = bb_hasRetrace ? (datetime)bb_retraceIdx : barTime;
                     bb_phase = PHASE_BUILDING; bb_dir = DIR_UP;
                     bb_anchor = rP; bb_startIdx = (int)rI;
                     bb_buildBars = 0; bb_barsSince = 0; bb_locked = false;
                     bb_hasDeepRetrace = false; bb_hasRetrace = false;
                     bb_bottom = rP; bb_top = high[i]; bb_extreme = high[i]; bb_extremeIdx = (int)barTime;
                  }
                  else
                  {
                     double rP = bb_hasRetrace ? bb_retrace : bb_top;
                     datetime rI = bb_hasRetrace ? (datetime)bb_retraceIdx : barTime;
                     bb_phase = PHASE_BUILDING; bb_dir = DIR_DOWN;
                     bb_anchor = rP; bb_startIdx = (int)rI;
                     bb_buildBars = 0; bb_barsSince = 0; bb_locked = false;
                     bb_hasDeepRetrace = false; bb_hasRetrace = false;
                     bb_top = rP; bb_bottom = low[i]; bb_extreme = low[i]; bb_extremeIdx = (int)barTime;
                  }
               }
               else
               {
                  if(bb_dir == DIR_UP)
                  {
                     datetime eI = (datetime)bb_extremeIdx;
                     bb_phase = PHASE_BUILDING; bb_dir = DIR_DOWN;
                     bb_anchor = bb_top; bb_startIdx = (int)eI;
                     bb_buildBars = 0; bb_barsSince = 0; bb_locked = false;
                     bb_hasDeepRetrace = false; bb_hasRetrace = false;
                     bb_bottom = low[i]; bb_extreme = low[i]; bb_extremeIdx = (int)barTime;
                  }
                  else
                  {
                     datetime eI = (datetime)bb_extremeIdx;
                     bb_phase = PHASE_BUILDING; bb_dir = DIR_UP;
                     bb_anchor = bb_bottom; bb_startIdx = (int)eI;
                     bb_buildBars = 0; bb_barsSince = 0; bb_locked = false;
                     bb_hasDeepRetrace = false; bb_hasRetrace = false;
                     bb_top = high[i]; bb_extreme = high[i]; bb_extremeIdx = (int)barTime;
                  }
               }
               bb_confirmLvl = CalcConfirmLevel(bb_top, bb_bottom, bb_dir, InpBbConfirmRatio);
            }

            // Draw confirmed or new building bubble
            color bbCol2 = (bb_phase == PHASE_BUILDING) ? g_bbBuildBg : g_bbConfBg;
            color bbBrd2 = (bb_phase == PHASE_BUILDING) ? g_bbBuildBrd : g_bbConfBrd;

            if(bb_boxName == "")
            {
               bb_boxCount++;
               bb_boxName = "ABB_box_" + IntegerToString(bb_boxCount);
               bb_midName = "ABB_mid_" + IntegerToString(bb_boxCount);
            }

            CreateOrUpdateBox(bb_boxName, (datetime)bb_startIdx, bb_top,
                              barTime, bb_bottom, bbCol2, bbBrd2);

            if(InpBbShow50)
            {
               double bbMid2 = bb_bottom + (bb_top - bb_bottom) * 0.5;
               CreateOrUpdateLine(bb_midName, (datetime)bb_startIdx, bbMid2,
                                  barTime, bbMid2, InpBb50Color, STYLE_DOT);
            }
         }
      } // end Bubble Engine
   } // end bar loop

   return(rates_total);
}
//+------------------------------------------------------------------+
