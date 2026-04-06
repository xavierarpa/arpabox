//+------------------------------------------------------------------+
//| ArpaBox_BubbleEngine.mq5                                         |
//| Arpa Bubble Engine — Standalone (Lock-Break)                     |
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
input group "▸ Bubble Engine"
input int    InpBbLookback      = 1;              // Swing Lookback
input double InpBbConfirmRatio  = 0.50;           // Confirm Ratio
input double InpBbBreakoutBuf   = 0.0;            // Breakout Buffer (pts)
input double InpBbMinHeight     = 0.0;            // Min Bubble Height
input int    InpBbMaxBuildBars  = 30;             // Max Build Bars
input bool   InpBbAutoConfirm   = true;           // Auto-confirmar
input bool   InpBbShowLabels    = false;          // Labels
input bool   InpBbShow50        = true;           // Línea 50%

input group "▸ Style"
input color  InpBbBuildColor    = C'128,0,128';   // BUILDING
input color  InpBbConfirmColor  = C'0,0,200';     // CONFIRMED
input color  InpBbBrokenColor   = clrGray;        // BROKEN
input color  InpBb50Color       = clrWhite;       // Color línea 50%

input group "▸ Performance"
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
bool   bb_hasRetrace     = false;

// Cached colors
color g_bbBuildBg   = 0;
color g_bbBuildBrd  = 0;
color g_bbConfBg    = 0;
color g_bbConfBrd   = 0;
color g_bbBrokenBg  = 0;
color g_bbBrokenBrd = 0;

// ============================================================================
// INITIALIZATION
// ============================================================================
int OnInit()
{
   IndicatorSetString(INDICATOR_SHORTNAME, "ArpaBox BubbleEngine");
   IndicatorSetInteger(INDICATOR_DIGITS, _Digits);

   g_bbBuildBg   = ApplyAlpha(InpBbBuildColor, 85);
   g_bbBuildBrd  = ApplyAlpha(InpBbBuildColor, 50);
   g_bbConfBg    = ApplyAlpha(InpBbConfirmColor, 80);
   g_bbConfBrd   = ApplyAlpha(InpBbConfirmColor, 40);
   g_bbBrokenBg  = ApplyAlpha(InpBbBrokenColor, 90);
   g_bbBrokenBrd = ApplyAlpha(clrGray, 70);

   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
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
      bb_phase = PHASE_NONE;
      bb_boxCount = 0;
      bb_hasRetrace = false;
      bb_hasDeepRetrace = false;
      ObjectsDeleteAll(0, "ABB_");
      if(InpMaxBars > 0 && rates_total > InpMaxBars)
         begin = rates_total - InpMaxBars;
   }

   int lb = InpBbLookback;

   for(int i = begin; i < rates_total; i++)
   {
      if(i == rates_total - 1) break;
      datetime barTime = time[i];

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

            if(bb_barsSince >= lb)
            {
               bb_locked     = true;
               bb_confirmLvl = CalcConfirmLevel(bb_top, bb_bottom, bb_dir, InpBbConfirmRatio);
            }
         }
         else
         {
            // ╌╌ BLOQUEADO: dimensiones congeladas ╌╌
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

            bool bbLB = false;

            // Lock-break CONTINUACIÓN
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

            // Lock-break FALLO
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

            // Check confirmation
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
            if(bb_boxName != "")
            {
               CreateOrUpdateBox(bb_boxName, (datetime)bb_startIdx, bb_top,
                                 barTime, bb_bottom,
                                 g_bbBrokenBg,
                                 g_bbBrokenBrd);
            }
            bb_boxName = "";
            bb_midName = "";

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

         // Draw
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
   }

   return(rates_total);
}
//+------------------------------------------------------------------+
