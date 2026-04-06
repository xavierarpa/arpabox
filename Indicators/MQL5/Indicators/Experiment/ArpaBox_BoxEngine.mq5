//+------------------------------------------------------------------+
//| ArpaBox_BoxEngine.mq5                                            |
//| Arpa Box Engine — Standalone                                     |
//| Split from ArpaBox_Indicator_v1.mq5                              |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property link      ""
#property version   "1.00"
#property indicator_chart_window
#property indicator_buffers 0
#property indicator_plots   0

// ============================================================================
// INPUTS
// ============================================================================
input group "▸ Box Engine"
input int    InpBxLookback      = 1;              // Swing Lookback
input double InpBxConfirmRatio  = 0.50;           // Confirm Ratio
input double InpBxBreakoutBuf   = 0.0;            // Breakout Buffer (pts)
input double InpBxMinHeight     = 0.0;            // Min Box Height (pts)
input int    InpBxMaxBuildBars  = 200;            // Max Build Bars
input bool   InpBxAllowDiscard  = false;          // Permitir descarte
input bool   InpBxShowDiscarded = false;          // Mostrar descartadas
input bool   InpBxShowLabels    = false;          // Labels
input bool   InpBxShow50        = true;           // Línea 50%

input group "▸ Style"
input color  InpBxBuildColor    = C'128,0,128';   // BUILDING
input color  InpBxConfirmColor  = C'0,0,200';     // CONFIRMED
input color  InpBxBrokenColor   = clrGray;        // BROKEN
input color  InpBxDiscardColor  = clrRed;         // DISCARDED
input color  InpBx50Color       = clrYellow;      // Color línea 50%

// ============================================================================
// CONSTANTS
// ============================================================================
#define PHASE_NONE      0
#define PHASE_BUILDING  1
#define PHASE_CONFIRMED 2
#define DIR_UP          1
#define DIR_DOWN       -1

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
bool   bx_hasRetrace = false;
bool   bx_hasExtreme = false;

// Cached colors
color g_bxBuildBg   = 0;
color g_bxBuildBrd  = 0;
color g_bxConfBg    = 0;
color g_bxConfBrd   = 0;
color g_bxBrokenBg  = 0;
color g_bxBrokenBrd = 0;
color g_bxDiscBg    = 0;
color g_bxDiscBrd   = 0;

// ============================================================================
// INITIALIZATION
// ============================================================================
int OnInit()
{
   IndicatorSetString(INDICATOR_SHORTNAME, "ArpaBox BoxEngine");
   IndicatorSetInteger(INDICATOR_DIGITS, _Digits);

   g_bxBuildBg   = ApplyAlpha(InpBxBuildColor, 75);
   g_bxBuildBrd  = ApplyAlpha(InpBxBuildColor, 30);
   g_bxConfBg    = ApplyAlpha(InpBxConfirmColor, 70);
   g_bxConfBrd   = ApplyAlpha(InpBxConfirmColor, 20);
   g_bxBrokenBg  = ApplyAlpha(InpBxBrokenColor, 80);
   g_bxBrokenBrd = ApplyAlpha(clrGray, 40);
   g_bxDiscBg    = ApplyAlpha(InpBxDiscardColor, 85);
   g_bxDiscBrd   = ApplyAlpha(clrRed, 50);

   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, "ABX_");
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

color ApplyAlpha(color clr, int alpha)
{
   int r = (int)((clr & 0xFF)       * (255 - alpha) / 255);
   int g = (int)(((clr >> 8) & 0xFF) * (255 - alpha) / 255);
   int b = (int)(((clr >> 16) & 0xFF) * (255 - alpha) / 255);
   return (color)((b << 16) | (g << 8) | r);
}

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
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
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
   if(rates_total < 10) return 0;

   int begin = (prev_calculated > 0) ? prev_calculated - 1 : 0;
   if(prev_calculated == 0)
   {
      bx_phase = PHASE_NONE;
      bx_boxCount = 0;
      bx_hasRetrace = false;
      bx_hasExtreme = false;
      ObjectsDeleteAll(0, "ABX_");
   }

   int lb = InpBxLookback;

   for(int i = begin; i < rates_total; i++)
   {
      if(i == rates_total - 1) break;
      datetime barTime = time[i];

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
                                    ApplyAlpha(InpBxDiscardColor, 85),
                                    ApplyAlpha(clrRed, 50));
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
            color bxCol = (bx_phase == PHASE_BUILDING) ? ApplyAlpha(InpBxBuildColor, 75) : ApplyAlpha(InpBxConfirmColor, 70);
            color bxBrd = (bx_phase == PHASE_BUILDING) ? ApplyAlpha(InpBxBuildColor, 30) : ApplyAlpha(InpBxConfirmColor, 20);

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
            if(bx_boxName != "")
            {
               CreateOrUpdateBox(bx_boxName, (datetime)bx_startIdx, bx_top,
                                 barTime, bx_bottom,
                                 ApplyAlpha(InpBxBrokenColor, 80),
                                 ApplyAlpha(clrGray, 40));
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

            string oldBoxName = bx_boxName;
            string oldMidName = bx_midName;
            bx_boxName = "";
            bx_midName = "";

            if(bxBreak == 1)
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
            else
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

         // Draw
         color bxCol2 = (bx_phase == PHASE_BUILDING) ? ApplyAlpha(InpBxBuildColor, 75) : ApplyAlpha(InpBxConfirmColor, 70);
         color bxBrd2 = (bx_phase == PHASE_BUILDING) ? ApplyAlpha(InpBxBuildColor, 30) : ApplyAlpha(InpBxConfirmColor, 20);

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
   }

   return(rates_total);
}
//+------------------------------------------------------------------+
