//+------------------------------------------------------------------+
//| ArpaBox_EA_v1.mq5                                                |
//| ArpaBox Expert Advisor v1 — Full Strategy Implementation         |
//| Box/Bubble Engine + Signal A/B + Risk Management + Session Filter|
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property link      ""
#property version   "1.00"

// ============================================================================
// INPUTS
// ============================================================================

// ── Strategy ────────────────────────────────────────────────────────────────
input group "▸ Strategy"
input int    InpSwingLookback   = 1;     // Swing Lookback (Box)
input double InpConfirmRatio    = 0.50;  // Confirm Ratio
input double InpBreakoutBuf     = 0.0;   // Breakout Buffer (pts)
input int    InpMaxBuildBars    = 200;   // Max Build Bars
input double InpMinBoxHeight    = 0.0;   // Min Box Height (pts)
input int    InpMAPeriod        = 500;   // MA Period (trend filter)
input ENUM_TIMEFRAMES InpHTF    = PERIOD_H4; // Higher TF for MA
input ENUM_TIMEFRAMES InpLTF    = PERIOD_H1; // Lower TF for boxes

// ── Risk Management ─────────────────────────────────────────────────────────
input group "▸ Risk"
input double InpRiskPct         = 1.0;   // Risk % per trade
input int    InpMaxTradesPerDay = 3;     // Max trades per day
input double InpDailyLossLimit  = 3.0;   // Daily loss limit %
input int    InpPauseHours      = 24;    // Pause hours after limit

// ── Signal Configuration ────────────────────────────────────────────────────
input group "▸ Signals"
input bool   InpSignalA         = true;  // Signal A (50% retrace + rejection)
input bool   InpSignalB         = true;  // Signal B (breakout + MA cross)
input double InpWickRatio       = 2.0;   // Wick/body ratio for rejection
input double InpWickBodyRatio   = 0.6;   // Wick/range ratio for rejection
input double InpZoneTolerance   = 0.30;  // Zone tolerance %

// ── Entry Mode ──────────────────────────────────────────────────────────────
input group "▸ Entry"
input bool   InpFragmented      = true;  // Use fragmented entries
input double InpFib1            = 0.500; // Fib level 1
input double InpFib2            = 0.618; // Fib level 2
input double InpFib3            = 0.764; // Fib level 3

// ── Session Filter ──────────────────────────────────────────────────────────
input group "▸ Sessions"
input bool   InpUseSession      = true;  // Filter by session
input int    InpLondonStartH    = 9;     // London start hour
input int    InpLondonStartM    = 0;     // London start minute
input int    InpLondonEndH      = 10;    // London end hour
input int    InpLondonEndM      = 0;     // London end minute
input int    InpNYStartH        = 15;    // NY start hour
input int    InpNYStartM        = 30;    // NY start minute
input int    InpNYEndH          = 16;    // NY end hour
input int    InpNYEndM          = 30;    // NY end minute
input int    InpGMTOffset       = 0;     // Broker GMT offset

// ── Visual ──────────────────────────────────────────────────────────────────
input group "▸ Visual"
input bool   InpShowBoxes       = true;  // Draw boxes on chart
input bool   InpShow50          = true;  // Draw 50% line
input color  InpBuildCol        = C'128,0,128'; // Building color
input color  InpConfirmCol      = C'0,0,200';   // Confirmed color
input color  InpBrokenCol       = clrGray;       // Broken color

// ============================================================================
// CONSTANTS
// ============================================================================
#define MAGIC_NUMBER    202604
#define PHASE_NONE      0
#define PHASE_BUILDING  1
#define PHASE_CONFIRMED 2
#define DIR_UP          1
#define DIR_DOWN       -1
#define TREND_BULLISH   1
#define TREND_BEARISH  -1
#define TREND_UNDEFINED 0

// ============================================================================
// BOX STATE
// ============================================================================
struct BoxState
{
   int    phase;
   int    dir;
   double top;
   double bottom;
   double anchor;
   double extreme;
   datetime extremeTime;
   double confirmLvl;
   double retrace;
   datetime retraceTime;
   datetime startTime;
   int    buildBars;
   int    barsSince;
   bool   locked;
   bool   hasRetrace;
   bool   hasExtreme;
   string boxName;
   string midName;
   int    boxCount;
};

// ============================================================================
// SIGNAL
// ============================================================================
struct TradeSignal
{
   bool   valid;
   int    direction;  // TREND_BULLISH or TREND_BEARISH
   double entry;
   double sl;
   double tp;
   string type;       // "A" or "B"
   double boxTop;
   double boxBottom;
};

// ============================================================================
// DAILY TRACKING
// ============================================================================
int    g_tradesToday   = 0;
double g_dailyPnL     = 0;
int    g_lastDay       = 0;
datetime g_pauseUntil  = 0;

// ============================================================================
// BOXES
// ============================================================================
BoxState g_box;
int g_trend = TREND_UNDEFINED;
double g_ma500Value = 0;

// Cached colors (set in OnInit)
color g_eaBuildBg   = 0;
color g_eaBuildBrd  = 0;
color g_eaConfBg    = 0;
color g_eaConfBrd   = 0;
color g_eaBrokenBg  = 0;

// ============================================================================
// INIT / DEINIT
// ============================================================================
int OnInit()
{
   ResetBox(g_box);
   g_box.boxCount = 0;
   g_tradesToday = 0;
   g_dailyPnL = 0;
   g_lastDay = 0;
   g_pauseUntil = 0;

   g_eaBuildBg  = ApplyAlpha(InpBuildCol, 75);
   g_eaBuildBrd = ApplyAlpha(InpBuildCol, 30);
   g_eaConfBg   = ApplyAlpha(InpConfirmCol, 70);
   g_eaConfBrd  = ApplyAlpha(InpConfirmCol, 20);
   g_eaBrokenBg = ApplyAlpha(InpBrokenCol, 80);

   Print("[ArpaBox EA] Initialized | Symbol=", _Symbol,
         " | Risk=", InpRiskPct, "% | MaxTrades=", InpMaxTradesPerDay);
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   if(InpShowBoxes)
      ObjectsDeleteAll(0, "ABEA_");
   Print("[ArpaBox EA] Deinitialized | Reason=", reason);
}

// ============================================================================
// HELPERS
// ============================================================================

void ResetBox(BoxState &box)
{
   box.phase = PHASE_NONE;
   box.dir = 0;
   box.top = 0; box.bottom = 0;
   box.anchor = 0; box.extreme = 0;
   box.extremeTime = 0;
   box.confirmLvl = 0;
   box.retrace = 0; box.retraceTime = 0;
   box.startTime = 0;
   box.buildBars = 0; box.barsSince = 0;
   box.locked = false;
   box.hasRetrace = false; box.hasExtreme = false;
   box.boxName = ""; box.midName = "";
}

double CalcConfirmLevel(double top, double bottom, int dir, double ratio)
{
   double h = top - bottom;
   return (dir == DIR_UP) ? top - h * ratio : bottom + h * ratio;
}

bool IsSwingLow(const double &low[], int idx, int lb, int total)
{
   if(idx - lb < 0 || idx + lb >= total) return false;
   double pivot = low[idx];
   for(int j = idx - lb; j <= idx + lb; j++)
   {
      if(j == idx) continue;
      if(low[j] < pivot) return false;
   }
   return true;
}

bool IsSwingHigh(const double &high[], int idx, int lb, int total)
{
   if(idx - lb < 0 || idx + lb >= total) return false;
   double pivot = high[idx];
   for(int j = idx - lb; j <= idx + lb; j++)
   {
      if(j == idx) continue;
      if(high[j] > pivot) return false;
   }
   return true;
}

color ApplyAlpha(color clr, int alpha)
{
   int r = (int)((clr & 0xFF) * (255 - alpha) / 255);
   int g = (int)(((clr >> 8) & 0xFF) * (255 - alpha) / 255);
   int b = (int)(((clr >> 16) & 0xFF) * (255 - alpha) / 255);
   return (color)((b << 16) | (g << 8) | r);
}

void DrawEABox(string name, datetime t1, double p1, datetime t2, double p2,
               color bgCol, color brdCol)
{
   if(ObjectFind(0, name) < 0)
   {
      ObjectCreate(0, name, OBJ_RECTANGLE, 0, t1, p1, t2, p2);
      ObjectSetInteger(0, name, OBJPROP_FILL, true);
      ObjectSetInteger(0, name, OBJPROP_BACK, true);
      ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
   }
   ObjectSetInteger(0, name, OBJPROP_TIME, 0, t1);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, p1);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, p2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, brdCol);
   ObjectSetInteger(0, name, OBJPROP_BGCOLOR, bgCol);
   ObjectSetInteger(0, name, OBJPROP_WIDTH, 1);
}

void DrawEALine(string name, datetime t1, double p1, datetime t2, double p2,
                color clr, ENUM_LINE_STYLE style = STYLE_DASH)
{
   if(ObjectFind(0, name) < 0)
   {
      ObjectCreate(0, name, OBJ_TREND, 0, t1, p1, t2, p2);
      ObjectSetInteger(0, name, OBJPROP_RAY_RIGHT, false);
      ObjectSetInteger(0, name, OBJPROP_RAY_LEFT, false);
      ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
      ObjectSetInteger(0, name, OBJPROP_BACK, true);
   }
   ObjectSetInteger(0, name, OBJPROP_TIME, 0, t1);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, p1);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, p2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_STYLE, style);
}

// ============================================================================
// SESSION FILTER
// ============================================================================

bool InTradingSession()
{
   if(!InpUseSession) return true;

   MqlDateTime dt;
   TimeCurrent(dt);
   int hour = dt.hour - InpGMTOffset;
   int min  = dt.min;
   int timeMinutes = hour * 60 + min;

   int londonStart = InpLondonStartH * 60 + InpLondonStartM;
   int londonEnd   = InpLondonEndH * 60 + InpLondonEndM;
   int nyStart     = InpNYStartH * 60 + InpNYStartM;
   int nyEnd       = InpNYEndH * 60 + InpNYEndM;

   if(timeMinutes >= londonStart && timeMinutes < londonEnd) return true;
   if(timeMinutes >= nyStart && timeMinutes < nyEnd) return true;

   return false;
}

// ============================================================================
// DAILY TRACKING
// ============================================================================

void CheckNewDay()
{
   MqlDateTime dt;
   TimeCurrent(dt);
   if(dt.day_of_year != g_lastDay)
   {
      g_tradesToday = 0;
      g_dailyPnL = 0;
      g_lastDay = dt.day_of_year;
   }
}

bool IsPaused()
{
   if(g_pauseUntil > 0 && TimeCurrent() < g_pauseUntil)
      return true;
   return false;
}

bool DailyLimitReached()
{
   double balance = AccountInfoDouble(ACCOUNT_BALANCE);
   if(balance <= 0) return false;
   if(g_dailyPnL / balance * 100.0 <= -InpDailyLossLimit)
   {
      g_pauseUntil = TimeCurrent() + InpPauseHours * 3600;
      Print("[ArpaBox EA] Daily loss limit reached: ", DoubleToString(g_dailyPnL, 2),
            " | Pausing for ", InpPauseHours, "h");
      return true;
   }
   return false;
}

// ============================================================================
// TREND DETECTION (MA500 on HTF)
// ============================================================================

int DetectTrend()
{
   double ma[];
   ArraySetAsSeries(ma, true);
   if(CopyBuffer(iMA(_Symbol, InpHTF, InpMAPeriod, 0, MODE_SMA, PRICE_CLOSE), 0, 0, 2, ma) < 2)
      return TREND_UNDEFINED;

   g_ma500Value = ma[0];

   double htfClose[];
   ArraySetAsSeries(htfClose, true);
   if(CopyClose(_Symbol, InpHTF, 0, 2, htfClose) < 2)
      return TREND_UNDEFINED;

   if(htfClose[0] > ma[0]) return TREND_BULLISH;
   if(htfClose[0] < ma[0]) return TREND_BEARISH;
   return TREND_UNDEFINED;
}

// ============================================================================
// BOX ENGINE (processes LTF bars)
// ============================================================================

void ProcessBoxEngine()
{
   // Get LTF candles
   double highs[], lows[], closes[];
   datetime times[];
   ArraySetAsSeries(highs, true);
   ArraySetAsSeries(lows, true);
   ArraySetAsSeries(closes, true);
   ArraySetAsSeries(times, true);

   int needed = InpMaxBuildBars + InpSwingLookback * 2 + 10;
   int copied = CopyHigh(_Symbol, InpLTF, 0, needed, highs);
   if(copied < needed) return;
   CopyLow(_Symbol, InpLTF, 0, needed, lows);
   CopyClose(_Symbol, InpLTF, 0, needed, closes);
   CopyTime(_Symbol, InpLTF, 0, needed, times);

   // Process last confirmed bar (index 1 in series)
   int i = 1; // last confirmed bar
   int lb = InpSwingLookback;
   datetime barTime = times[0]; // current bar for drawing extension

   // Note: with ArraySetAsSeries, [0] = newest, [1] = prev bar, etc.
   // Swing detection checks around index i

   // A) PHASE_NONE
   if(g_box.phase == PHASE_NONE)
   {
      // Check for swing low/high at offset lb from bar 1
      int checkIdx = i + lb; // look lb bars back from confirmed bar
      if(checkIdx + lb < copied)
      {
         bool foundLow = true;
         bool foundHigh = true;
         double pivLow = lows[checkIdx];
         double pivHigh = highs[checkIdx];

         for(int j = checkIdx - lb; j <= checkIdx + lb; j++)
         {
            if(j == checkIdx) continue;
            if(j < 0 || j >= copied) { foundLow = false; foundHigh = false; break; }
            if(lows[j] < pivLow) foundLow = false;
            if(highs[j] > pivHigh) foundHigh = false;
         }

         if(foundLow && !foundHigh)
         {
            g_box.phase = PHASE_BUILDING;
            g_box.dir = DIR_UP;
            g_box.anchor = pivLow;
            g_box.startTime = times[checkIdx];
            g_box.buildBars = 0;
            g_box.barsSince = 0;
            g_box.locked = false;
            g_box.hasRetrace = false;
            g_box.bottom = pivLow;
            g_box.top = pivLow;
            g_box.extreme = pivLow;
            g_box.extremeTime = times[checkIdx];
            g_box.hasExtreme = true;
            g_box.confirmLvl = CalcConfirmLevel(pivLow, pivLow, DIR_UP, InpConfirmRatio);
         }
         else if(foundHigh && !foundLow)
         {
            g_box.phase = PHASE_BUILDING;
            g_box.dir = DIR_DOWN;
            g_box.anchor = pivHigh;
            g_box.startTime = times[checkIdx];
            g_box.buildBars = 0;
            g_box.barsSince = 0;
            g_box.locked = false;
            g_box.hasRetrace = false;
            g_box.top = pivHigh;
            g_box.bottom = pivHigh;
            g_box.extreme = pivHigh;
            g_box.extremeTime = times[checkIdx];
            g_box.hasExtreme = true;
            g_box.confirmLvl = CalcConfirmLevel(pivHigh, pivHigh, DIR_DOWN, InpConfirmRatio);
         }
      }
   }
   // B) BUILDING
   else if(g_box.phase == PHASE_BUILDING)
   {
      g_box.buildBars++;

      bool newExt = false;
      if(g_box.dir == DIR_UP)
      {
         if(highs[i] > g_box.top)
         {
            g_box.top = highs[i];
            g_box.extreme = highs[i];
            g_box.extremeTime = times[i];
            g_box.hasExtreme = true;
            newExt = true;
         }
      }
      else
      {
         if(lows[i] < g_box.bottom)
         {
            g_box.bottom = lows[i];
            g_box.extreme = lows[i];
            g_box.extremeTime = times[i];
            g_box.hasExtreme = true;
            newExt = true;
         }
      }

      if(newExt)
      {
         g_box.barsSince = 0;
         g_box.locked = false;
      }
      else
         g_box.barsSince++;

      if(!g_box.locked && g_box.barsSince >= lb)
         g_box.locked = true;

      double boxH = g_box.top - g_box.bottom;
      if(g_box.locked && boxH >= InpMinBoxHeight)
      {
         g_box.confirmLvl = CalcConfirmLevel(g_box.top, g_box.bottom, g_box.dir, InpConfirmRatio);
         bool conf = false;
         if(g_box.dir == DIR_UP)
            conf = (lows[i] <= g_box.confirmLvl);
         else
            conf = (highs[i] >= g_box.confirmLvl);

         if(conf)
         {
            g_box.phase = PHASE_CONFIRMED;
            if(g_box.dir == DIR_UP)
            {
               g_box.retrace = lows[i];
               g_box.retraceTime = times[i];
            }
            else
            {
               g_box.retrace = highs[i];
               g_box.retraceTime = times[i];
            }
            g_box.hasRetrace = true;
            Print("[ArpaBox EA] Box CONFIRMED | Dir=", (g_box.dir == DIR_UP ? "UP" : "DN"),
                  " | Top=", g_box.top, " | Bot=", g_box.bottom);
         }
      }

      // Discard
      if(g_box.buildBars > InpMaxBuildBars && g_box.phase == PHASE_BUILDING)
      {
         Print("[ArpaBox EA] Box DISCARDED after ", g_box.buildBars, " bars");
         if(InpShowBoxes && g_box.boxName != "")
         {
            DrawEABox(g_box.boxName, g_box.startTime, g_box.top,
                      barTime, g_box.bottom,
                      g_eaBrokenBg, clrGray);
         }
         g_box.boxName = "";
         g_box.midName = "";
         g_box.phase = PHASE_NONE;
      }

      // Draw
      if(InpShowBoxes && g_box.phase != PHASE_NONE)
      {
         color bgCol = (g_box.phase == PHASE_BUILDING) ? g_eaBuildBg : g_eaConfBg;
         color brdCol = (g_box.phase == PHASE_BUILDING) ? g_eaBuildBrd : g_eaConfBrd;

         if(g_box.boxName == "")
         {
            g_box.boxCount++;
            g_box.boxName = "ABEA_box_" + IntegerToString(g_box.boxCount);
            g_box.midName = "ABEA_mid_" + IntegerToString(g_box.boxCount);
         }
         DrawEABox(g_box.boxName, g_box.startTime, g_box.top, barTime, g_box.bottom, bgCol, brdCol);

         if(InpShow50)
         {
            double mid = g_box.bottom + (g_box.top - g_box.bottom) * 0.5;
            DrawEALine(g_box.midName, g_box.startTime, mid, barTime, mid, clrYellow);
         }
      }
   }
   // C) CONFIRMED
   else if(g_box.phase == PHASE_CONFIRMED)
   {
      // Track retrace
      if(g_box.dir == DIR_UP)
      {
         if(!g_box.hasRetrace || lows[i] < g_box.retrace)
         {
            g_box.retrace = lows[i]; g_box.retraceTime = times[i];
            g_box.hasRetrace = true;
         }
      }
      else
      {
         if(!g_box.hasRetrace || highs[i] > g_box.retrace)
         {
            g_box.retrace = highs[i]; g_box.retraceTime = times[i];
            g_box.hasRetrace = true;
         }
      }

      // Check breakout
      int bxBreak = 0;
      if(g_box.dir == DIR_UP)
      {
         if(closes[i] > g_box.top + InpBreakoutBuf) bxBreak = 1;
         else if(closes[i] < g_box.bottom - InpBreakoutBuf) bxBreak = -1;
      }
      else
      {
         if(closes[i] < g_box.bottom - InpBreakoutBuf) bxBreak = 1;
         else if(closes[i] > g_box.top + InpBreakoutBuf) bxBreak = -1;
      }

      if(bxBreak != 0)
      {
         Print("[ArpaBox EA] Box BROKEN | Break=", bxBreak,
               " | Dir=", (g_box.dir == DIR_UP ? "UP" : "DN"));

         if(InpShowBoxes && g_box.boxName != "")
         {
            DrawEABox(g_box.boxName, g_box.startTime, g_box.top,
                      barTime, g_box.bottom,
                      g_eaBrokenBg, clrGray);
         }

         string oldBox = g_box.boxName;
         g_box.boxName = "";
         g_box.midName = "";

         // Spawn new box
         if(bxBreak == 1)
         {
            if(g_box.dir == DIR_UP)
            {
               double rP = g_box.hasRetrace ? g_box.retrace : g_box.bottom;
               datetime rI = g_box.hasRetrace ? g_box.retraceTime : barTime;
               g_box.phase = PHASE_BUILDING; g_box.dir = DIR_UP;
               g_box.anchor = rP; g_box.startTime = rI;
               g_box.buildBars = 0; g_box.barsSince = 0; g_box.locked = false;
               g_box.hasRetrace = false;
               g_box.bottom = rP; g_box.top = highs[i];
               g_box.extreme = highs[i]; g_box.extremeTime = times[i];
            }
            else
            {
               double rP = g_box.hasRetrace ? g_box.retrace : g_box.top;
               datetime rI = g_box.hasRetrace ? g_box.retraceTime : barTime;
               g_box.phase = PHASE_BUILDING; g_box.dir = DIR_DOWN;
               g_box.anchor = rP; g_box.startTime = rI;
               g_box.buildBars = 0; g_box.barsSince = 0; g_box.locked = false;
               g_box.hasRetrace = false;
               g_box.top = rP; g_box.bottom = lows[i];
               g_box.extreme = lows[i]; g_box.extremeTime = times[i];
            }
         }
         else
         {
            if(g_box.dir == DIR_UP)
            {
               datetime eI = g_box.hasExtreme ? g_box.extremeTime : barTime;
               g_box.phase = PHASE_BUILDING; g_box.dir = DIR_DOWN;
               g_box.anchor = g_box.top; g_box.startTime = eI;
               g_box.buildBars = 0; g_box.barsSince = 0; g_box.locked = false;
               g_box.hasRetrace = false;
               g_box.bottom = lows[i]; g_box.extreme = lows[i]; g_box.extremeTime = times[i];
            }
            else
            {
               datetime eI = g_box.hasExtreme ? g_box.extremeTime : barTime;
               g_box.phase = PHASE_BUILDING; g_box.dir = DIR_UP;
               g_box.anchor = g_box.bottom; g_box.startTime = eI;
               g_box.buildBars = 0; g_box.barsSince = 0; g_box.locked = false;
               g_box.hasRetrace = false;
               g_box.top = highs[i]; g_box.extreme = highs[i]; g_box.extremeTime = times[i];
            }
         }
         g_box.confirmLvl = CalcConfirmLevel(g_box.top, g_box.bottom, g_box.dir, InpConfirmRatio);
      }

      // Draw
      if(InpShowBoxes)
      {
         color bgCol = (g_box.phase == PHASE_BUILDING) ? g_eaBuildBg : g_eaConfBg;
         color brdCol = (g_box.phase == PHASE_BUILDING) ? g_eaBuildBrd : g_eaConfBrd;

         if(g_box.boxName == "")
         {
            g_box.boxCount++;
            g_box.boxName = "ABEA_box_" + IntegerToString(g_box.boxCount);
            g_box.midName = "ABEA_mid_" + IntegerToString(g_box.boxCount);
         }
         DrawEABox(g_box.boxName, g_box.startTime, g_box.top, barTime, g_box.bottom, bgCol, brdCol);

         if(InpShow50)
         {
            double mid = g_box.bottom + (g_box.top - g_box.bottom) * 0.5;
            DrawEALine(g_box.midName, g_box.startTime, mid, barTime, mid, clrYellow);
         }
      }
   }
}

// ============================================================================
// REJECTION DETECTION
// ============================================================================

bool IsRejection(int dir, double open_, double high_, double low_, double close_)
{
   double body = MathAbs(close_ - open_);
   double range = high_ - low_;
   if(range <= 0) return false;

   double upperWick = high_ - MathMax(open_, close_);
   double lowerWick = MathMin(open_, close_) - low_;

   if(dir == DIR_UP) // bullish rejection = long lower wick
   {
      if(body == 0) body = range * 0.01; // tiny body = doji
      if(lowerWick / body >= InpWickRatio && lowerWick / range >= InpWickBodyRatio)
         return true;
      // Engulfing: close > open and big body
      if(close_ > open_ && body / range >= 0.6)
         return true;
   }
   else // bearish rejection = long upper wick
   {
      if(body == 0) body = range * 0.01;
      if(upperWick / body >= InpWickRatio && upperWick / range >= InpWickBodyRatio)
         return true;
      if(close_ < open_ && body / range >= 0.6)
         return true;
   }
   return false;
}

// ============================================================================
// SIGNAL DETECTION
// ============================================================================

TradeSignal DetectSignal()
{
   TradeSignal sig;
   sig.valid = false;

   if(g_box.phase != PHASE_CONFIRMED) return sig;
   if(g_trend == TREND_UNDEFINED) return sig;

   // Get current bar data
   double highs[], lows[], opens[], closes[];
   ArraySetAsSeries(highs, true);
   ArraySetAsSeries(lows, true);
   ArraySetAsSeries(opens, true);
   ArraySetAsSeries(closes, true);
   CopyHigh(_Symbol, InpLTF, 0, 3, highs);
   CopyLow(_Symbol, InpLTF, 0, 3, lows);
   CopyOpen(_Symbol, InpLTF, 0, 3, opens);
   CopyClose(_Symbol, InpLTF, 0, 3, closes);

   double boxMid = g_box.bottom + (g_box.top - g_box.bottom) * 0.5;
   double zoneTol = (g_box.top - g_box.bottom) * InpZoneTolerance;

   // ── Signal A: 50% retrace + rejection ──
   if(InpSignalA)
   {
      if(g_box.dir == DIR_UP && g_trend == TREND_BULLISH)
      {
         // Price retraced to 50% zone
         if(lows[1] <= boxMid + zoneTol && lows[1] >= g_box.bottom)
         {
            if(IsRejection(DIR_UP, opens[1], highs[1], lows[1], closes[1]))
            {
               sig.valid = true;
               sig.direction = TREND_BULLISH;
               sig.entry = closes[1];
               sig.sl = g_box.bottom - InpBreakoutBuf;
               sig.tp = g_box.top + (g_box.top - g_box.bottom); // 1:1 RR min
               sig.type = "A";
               sig.boxTop = g_box.top;
               sig.boxBottom = g_box.bottom;
               return sig;
            }
         }
      }
      else if(g_box.dir == DIR_DOWN && g_trend == TREND_BEARISH)
      {
         if(highs[1] >= boxMid - zoneTol && highs[1] <= g_box.top)
         {
            if(IsRejection(DIR_DOWN, opens[1], highs[1], lows[1], closes[1]))
            {
               sig.valid = true;
               sig.direction = TREND_BEARISH;
               sig.entry = closes[1];
               sig.sl = g_box.top + InpBreakoutBuf;
               sig.tp = g_box.bottom - (g_box.top - g_box.bottom);
               sig.type = "A";
               sig.boxTop = g_box.top;
               sig.boxBottom = g_box.bottom;
               return sig;
            }
         }
      }
   }

   // ── Signal B: Breakout + MA cross ──
   if(InpSignalB)
   {
      // Check if previous bar broke box AND crossed MA
      if(g_box.dir == DIR_UP && g_trend == TREND_BULLISH)
      {
         if(closes[1] > g_box.top && closes[2] <= g_box.top)
         {
            // Check MA cross
            if(closes[2] < g_ma500Value && closes[1] > g_ma500Value)
            {
               sig.valid = true;
               sig.direction = TREND_BULLISH;
               sig.entry = closes[1];
               sig.sl = g_box.bottom;
               sig.tp = closes[1] + (closes[1] - g_box.bottom);
               sig.type = "B";
               sig.boxTop = g_box.top;
               sig.boxBottom = g_box.bottom;
               return sig;
            }
         }
      }
      else if(g_box.dir == DIR_DOWN && g_trend == TREND_BEARISH)
      {
         if(closes[1] < g_box.bottom && closes[2] >= g_box.bottom)
         {
            if(closes[2] > g_ma500Value && closes[1] < g_ma500Value)
            {
               sig.valid = true;
               sig.direction = TREND_BEARISH;
               sig.entry = closes[1];
               sig.sl = g_box.top;
               sig.tp = closes[1] - (g_box.top - closes[1]);
               sig.type = "B";
               sig.boxTop = g_box.top;
               sig.boxBottom = g_box.bottom;
               return sig;
            }
         }
      }
   }

   return sig;
}

// ============================================================================
// INVALIDATION CHECK
// ============================================================================

bool IsInvalidated()
{
   if(g_box.phase != PHASE_CONFIRMED) return false;

   double closes[];
   ArraySetAsSeries(closes, true);
   CopyClose(_Symbol, InpLTF, 0, 2, closes);

   double boxH = g_box.top - g_box.bottom;
   double fib764 = (g_box.dir == DIR_UP) ? g_box.top - boxH * 0.764
                                          : g_box.bottom + boxH * 0.764;

   // Check 0.764 fib exit
   if(g_box.dir == DIR_UP && closes[1] < fib764) return true;
   if(g_box.dir == DIR_DOWN && closes[1] > fib764) return true;

   // Check MA cross against trend
   if(g_box.dir == DIR_UP && closes[1] < g_ma500Value) return true;
   if(g_box.dir == DIR_DOWN && closes[1] > g_ma500Value) return true;

   // Spread check
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double spread = ask - bid;
   double avgSpread = SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) * _Point;
   if(spread > avgSpread * 2.0 && avgSpread > 0) return true;

   return false;
}

// ============================================================================
// LOT CALCULATION
// ============================================================================

double CalcLot(double entryPrice, double slPrice)
{
   double balance = AccountInfoDouble(ACCOUNT_BALANCE);
   double riskAmount = balance * InpRiskPct / 100.0;
   double slDistance = MathAbs(entryPrice - slPrice);

   if(slDistance <= 0) return 0;

   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tickValue <= 0 || tickSize <= 0) return 0;

   double lotSize = riskAmount / (slDistance / tickSize * tickValue);

   double minLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double lotStep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);

   // Round to lot step
   lotSize = MathFloor(lotSize / lotStep) * lotStep;
   lotSize = MathMax(lotSize, minLot);
   lotSize = MathMin(lotSize, maxLot);

   return NormalizeDouble(lotSize, 2);
}

// ============================================================================
// ORDER EXECUTION
// ============================================================================

bool PlaceMarketOrder(TradeSignal &sig, double lot)
{
   MqlTradeRequest request = {};
   MqlTradeResult  result  = {};

   bool isBuy = (sig.direction == TREND_BULLISH);
   request.action   = TRADE_ACTION_DEAL;
   request.symbol   = _Symbol;
   request.volume   = lot;
   request.type     = isBuy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   request.price    = isBuy ? SymbolInfoDouble(_Symbol, SYMBOL_ASK) : SymbolInfoDouble(_Symbol, SYMBOL_BID);
   request.sl       = NormalizeDouble(sig.sl, _Digits);
   request.tp       = NormalizeDouble(sig.tp, _Digits);
   request.deviation = 20;
   request.magic    = MAGIC_NUMBER;
   request.comment  = "ArpaBox " + sig.type;
   request.type_time = ORDER_TIME_GTC;
   request.type_filling = ORDER_FILLING_IOC;

   if(!OrderSend(request, result))
   {
      Print("[ArpaBox EA] Order FAILED: ", result.retcode, " | ", result.comment);
      return false;
   }

   if(result.retcode != TRADE_RETCODE_DONE)
   {
      Print("[ArpaBox EA] Order REJECTED: ", result.retcode, " | ", result.comment);
      return false;
   }

   Print("[ArpaBox EA] Order FILLED: Ticket=", result.order,
         " | Type=", (isBuy ? "BUY" : "SELL"),
         " | Lot=", lot,
         " | Price=", result.price,
         " | SL=", sig.sl,
         " | Signal=", sig.type);
   return true;
}

bool PlaceFragmentedOrders(TradeSignal &sig)
{
   double boxH = sig.boxTop - sig.boxBottom;
   double fibs[3];
   fibs[0] = InpFib1;
   fibs[1] = InpFib2;
   fibs[2] = InpFib3;

   double totalLot = CalcLot(sig.entry, sig.sl);
   if(totalLot <= 0) return false;

   double lotStep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double minLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);

   int placed = 0;
   for(int k = 0; k < 3; k++)
   {
      double level;
      if(sig.direction == TREND_BULLISH)
         level = sig.boxTop - boxH * fibs[k]; // retrace levels
      else
         level = sig.boxBottom + boxH * fibs[k];

      double fragLot = totalLot / 3.0;
      fragLot = MathFloor(fragLot / lotStep) * lotStep;
      if(fragLot < minLot) fragLot = minLot;

      MqlTradeRequest request = {};
      MqlTradeResult  result  = {};

      bool isBuy = (sig.direction == TREND_BULLISH);
      request.action = TRADE_ACTION_PENDING;
      request.symbol = _Symbol;
      request.volume = fragLot;
      request.type   = isBuy ? ORDER_TYPE_BUY_LIMIT : ORDER_TYPE_SELL_LIMIT;
      request.price  = NormalizeDouble(level, _Digits);
      request.sl     = NormalizeDouble(sig.sl, _Digits);
      request.tp     = NormalizeDouble(sig.tp, _Digits);
      request.deviation = 20;
      request.magic  = MAGIC_NUMBER;
      request.comment = StringFormat("ArpaBox %s F%d", sig.type, k + 1);
      request.type_time = ORDER_TIME_GTC;
      request.type_filling = ORDER_FILLING_IOC;

      if(OrderSend(request, result))
      {
         if(result.retcode == TRADE_RETCODE_DONE)
         {
            Print("[ArpaBox EA] Limit order placed: Level=", level,
                  " | Lot=", fragLot, " | Fib=", fibs[k]);
            placed++;
         }
      }
   }

   return (placed > 0);
}

// ============================================================================
// POSITION MANAGEMENT
// ============================================================================

void ManageOpenPositions()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;
      if(PositionGetInteger(POSITION_MAGIC) != MAGIC_NUMBER) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;

      double posEntry = PositionGetDouble(POSITION_PRICE_OPEN);
      double posSL    = PositionGetDouble(POSITION_SL);
      double posTP    = PositionGetDouble(POSITION_TP);
      double posLot   = PositionGetDouble(POSITION_VOLUME);
      ENUM_POSITION_TYPE posType = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);

      double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
      double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
      double currentPrice = (posType == POSITION_TYPE_BUY) ? bid : ask;

      // Move SL to breakeven when price advances 50%
      double distToTP = MathAbs(posTP - posEntry);
      double distCurrent = (posType == POSITION_TYPE_BUY) ? (currentPrice - posEntry) : (posEntry - currentPrice);

      if(distCurrent >= distToTP * 0.5)
      {
         double beSL = posEntry;
         if(posType == POSITION_TYPE_BUY && posSL < beSL)
         {
            MqlTradeRequest req = {};
            MqlTradeResult  res = {};
            req.action   = TRADE_ACTION_SLTP;
            req.symbol   = _Symbol;
            req.position = ticket;
            req.sl       = NormalizeDouble(beSL, _Digits);
            req.tp       = posTP;
            if(OrderSend(req, res))
            {
               Print("[ArpaBox EA] SL → Breakeven | Ticket=", ticket, " | SL=", beSL);
            }
         }
         else if(posType == POSITION_TYPE_SELL && posSL > beSL)
         {
            MqlTradeRequest req = {};
            MqlTradeResult  res = {};
            req.action   = TRADE_ACTION_SLTP;
            req.symbol   = _Symbol;
            req.position = ticket;
            req.sl       = NormalizeDouble(beSL, _Digits);
            req.tp       = posTP;
            if(OrderSend(req, res))
            {
               Print("[ArpaBox EA] SL → Breakeven | Ticket=", ticket, " | SL=", beSL);
            }
         }
      }

      // Trail SL with confirmed boxes
      if(g_box.phase == PHASE_CONFIRMED)
      {
         if(posType == POSITION_TYPE_BUY && g_box.dir == DIR_UP)
         {
            // Trail SL up to box bottom
            if(g_box.bottom > posSL && g_box.bottom < currentPrice)
            {
               MqlTradeRequest req = {};
               MqlTradeResult  res = {};
               req.action   = TRADE_ACTION_SLTP;
               req.symbol   = _Symbol;
               req.position = ticket;
               req.sl       = NormalizeDouble(g_box.bottom, _Digits);
               req.tp       = posTP;
               if(OrderSend(req, res))
               {
                  Print("[ArpaBox EA] SL → Box bottom | Ticket=", ticket,
                        " | SL=", g_box.bottom);
               }
            }
         }
         else if(posType == POSITION_TYPE_SELL && g_box.dir == DIR_DOWN)
         {
            if(g_box.top < posSL && g_box.top > currentPrice)
            {
               MqlTradeRequest req = {};
               MqlTradeResult  res = {};
               req.action   = TRADE_ACTION_SLTP;
               req.symbol   = _Symbol;
               req.position = ticket;
               req.sl       = NormalizeDouble(g_box.top, _Digits);
               req.tp       = posTP;
               if(OrderSend(req, res))
               {
                  Print("[ArpaBox EA] SL → Box top | Ticket=", ticket,
                        " | SL=", g_box.top);
               }
            }
         }
      }
   }
}

// Count ArpaBox positions
int CountArpaBoxPositions()
{
   int count = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;
      if(PositionGetInteger(POSITION_MAGIC) != MAGIC_NUMBER) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      count++;
   }
   return count;
}

// Count ArpaBox pending orders
int CountArpaBoxPending()
{
   int count = 0;
   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0) continue;
      if(OrderGetInteger(ORDER_MAGIC) != MAGIC_NUMBER) continue;
      if(OrderGetString(ORDER_SYMBOL) != _Symbol) continue;
      count++;
   }
   return count;
}

// Cancel all ArpaBox pending orders
void CancelAllPending()
{
   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0) continue;
      if(OrderGetInteger(ORDER_MAGIC) != MAGIC_NUMBER) continue;
      if(OrderGetString(ORDER_SYMBOL) != _Symbol) continue;

      MqlTradeRequest req = {};
      MqlTradeResult  res = {};
      req.action = TRADE_ACTION_REMOVE;
      req.order  = ticket;
      OrderSend(req, res);
   }
}

// ============================================================================
// MAIN TICK
// ============================================================================

void OnTick()
{
   // --- Daily tracking ---
   CheckNewDay();

   // --- Safeguards ---
   if(IsPaused())
   {
      Comment("[ArpaBox EA] PAUSED until ", TimeToString(g_pauseUntil));
      return;
   }

   if(DailyLimitReached()) return;

   // --- Process box engine on new bar ---
   static datetime lastBarTime = 0;
   datetime currentBarTime[];
   ArraySetAsSeries(currentBarTime, true);
   CopyTime(_Symbol, InpLTF, 0, 1, currentBarTime);

   if(currentBarTime[0] == lastBarTime) 
   {
      // Same bar — just manage positions
      ManageOpenPositions();
      return;
   }
   lastBarTime = currentBarTime[0];

   // --- Trend detection ---
   g_trend = DetectTrend();

   // --- Box engine ---
   ProcessBoxEngine();

   // --- Invalidation check ---
   if(IsInvalidated())
   {
      if(CountArpaBoxPending() > 0)
      {
         Print("[ArpaBox EA] INVALIDATED — cancelling pending orders");
         CancelAllPending();
      }
      return;
   }

   // --- Session filter ---
   if(!InTradingSession()) return;

   // --- Max trades check ---
   if(g_tradesToday >= InpMaxTradesPerDay) return;

   // --- Already positioned? ---
   if(CountArpaBoxPositions() > 0 || CountArpaBoxPending() > 0)
   {
      ManageOpenPositions();
      return;
   }

   // --- Signal detection ---
   TradeSignal sig = DetectSignal();
   if(!sig.valid) return;

   // --- Trend alignment ---
   if(sig.direction == TREND_BULLISH && g_trend != TREND_BULLISH) return;
   if(sig.direction == TREND_BEARISH && g_trend != TREND_BEARISH) return;

   // --- Execute ---
   Print("[ArpaBox EA] SIGNAL: ", sig.type,
         " | Dir=", (sig.direction == TREND_BULLISH ? "BULL" : "BEAR"),
         " | Entry=", sig.entry, " | SL=", sig.sl);

   bool success = false;
   if(InpFragmented)
   {
      success = PlaceFragmentedOrders(sig);
   }
   else
   {
      double lot = CalcLot(sig.entry, sig.sl);
      if(lot > 0)
         success = PlaceMarketOrder(sig, lot);
   }

   if(success)
   {
      g_tradesToday++;
      Print("[ArpaBox EA] Trade #", g_tradesToday, " placed successfully");
   }

   // --- Manage open positions ---
   ManageOpenPositions();
}

//+------------------------------------------------------------------+
// OnTradeTransaction — track daily P&L
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
   {
      if(HistoryDealSelect(trans.deal))
      {
         if(HistoryDealGetInteger(trans.deal, DEAL_MAGIC) == MAGIC_NUMBER)
         {
            double profit = HistoryDealGetDouble(trans.deal, DEAL_PROFIT);
            double commission = HistoryDealGetDouble(trans.deal, DEAL_COMMISSION);
            double swap = HistoryDealGetDouble(trans.deal, DEAL_SWAP);
            g_dailyPnL += profit + commission + swap;
         }
      }
   }
}
//+------------------------------------------------------------------+
