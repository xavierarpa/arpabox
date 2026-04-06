//+------------------------------------------------------------------+
//| ArpaBox_StructureBoxes_v1.mq5                                    |
//| Arpa Structure Boxes v1 — ZigZag + HH/HL/LH/LL + Structure Boxes|
//| Translated from Pine Script ArpaBox_StructureBoxes_v1.pine       |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property link      ""
#property version   "1.00"
#property indicator_chart_window
#property indicator_buffers 4
#property indicator_plots   2

// ZigZag line up
#property indicator_label1  "ZZ Up"
#property indicator_type1   DRAW_NONE

// ZigZag line down
#property indicator_label2  "ZZ Down"
#property indicator_type2   DRAW_NONE

// ============================================================================
// INPUTS
// ============================================================================
input group "▸ Structure"
input int    InpLb          = 1;            // Swing Lookback
input bool   InpShowZZ      = true;         // ZigZag
input bool   InpShowLabels  = true;         // HH/HL/LH/LL Labels
input bool   InpShowBoxes   = true;         // Boxes
input bool   InpShow50      = true;         // Línea 50%
input string InpRetMode_    = "Último";     // Retrace para caja (Primero/Último/Más profundo)
input bool   InpShowRaw     = false;        // Raw pivots (debug)
input bool   InpShowAB      = false;        // AB levels (debug)
input bool   InpShowPB      = false;        // Pivot boxes (debug)

input group "▸ Style"
input color  InpZZUpCol     = clrTeal;      // ZigZag Up
input color  InpZZDnCol     = clrRed;       // ZigZag Down
input color  InpUpBoxCol    = C'0,128,128'; // Up Box bg
input color  InpDnBoxCol    = C'200,0,0';   // Down Box bg
input color  InpUpBrdCol    = clrTeal;      // Up Border
input color  InpDnBrdCol    = clrRed;       // Down Border
input color  InpBullLblCol  = clrTeal;      // HH/HL label
input color  InpBearLblCol  = clrRed;       // LH/LL label
input color  InpCol50       = clrWhite;     // Color 50%

input group "▸ Debug Style"
input color  InpAbActiveCol = clrOrange;    // AB activo
input color  InpAbBrokenCol = clrGray;      // AB roto

input group "▸ Performance"
input int    InpMaxBars      = 5000;        // Max barras a procesar (0 = todas)

// ============================================================================
// RETRACE MODE ENUM
// ============================================================================
enum ENUM_RET_MODE { RET_FIRST, RET_LAST, RET_DEEPEST };

ENUM_RET_MODE RetMode;

// ============================================================================
// BUFFERS (placeholder — we draw objects instead)
// ============================================================================
double ZZUpBuf[];
double ZZDnBuf[];
double AuxBuf1[];
double AuxBuf2[];

// ============================================================================
// RETRACE STATE
// ============================================================================
struct RetState
{
   double firstVal;
   double deepVal;
   double lastVal;
   datetime firstT;
   datetime deepT;
   datetime lastT;
   bool hasFirst;
   bool hasDeep;
   bool hasLast;
};

// ============================================================================
// GLOBAL STATE
// ============================================================================
// ZigZag
int    g_dir     = 0;     // 0=init, 1=high, -1=low
double g_swH     = 0;
datetime g_swHt  = 0;
int    g_swHbi   = 0;
double g_swL     = 0;
datetime g_swLt  = 0;
int    g_swLbi   = 0;
double g_swHprev = 0;
double g_swLprev = 0;

// Active box
string g_activeBoxName = "";
string g_activeMidName = "";
double g_activeTop     = 0;
double g_activeBot     = 0;
bool   g_boxFrozen     = true;
double g_boxBaseVal    = 0;
datetime g_boxBaseT    = 0;

// Structure memory
double   g_prevHH  = 0;
datetime g_prevHHt = 0;
double   g_prevLL  = 0;
datetime g_prevLLt = 0;
bool     g_hasPrevHH = false;
bool     g_hasPrevLL = false;

// Retrace tracking
RetState g_retHL;  // pivot lows → bull box bottom
RetState g_retLH;  // pivot highs → bear box top

// Counters
int g_objCount = 0;
int g_zzCount  = 0;
int g_lblCount = 0;
int g_abCount  = 0;
int g_pbCount  = 0;

// Debug AB arrays (simple tracking)
#define MAX_AB_LINES 500
string g_abNames[MAX_AB_LINES];
double g_abLevels[MAX_AB_LINES];
bool   g_abIsSupp[MAX_AB_LINES];
int    g_abSize = 0;

// Debug PB arrays
#define MAX_PB_BOXES 200
string g_pbNames[MAX_PB_BOXES];
double g_pbTops[MAX_PB_BOXES];
double g_pbBots[MAX_PB_BOXES];
int    g_pbSize = 0;
int    g_pbStep = 0;
bool   g_pbIsHigh = false;
double g_pbVal1 = 0;
datetime g_pbT1 = 0;

// Cached colors (pre-calculated in OnInit)
color g_upBoxBg  = 0;
color g_dnBoxBg  = 0;
color g_pbBoxBg  = 0;
color g_pbBoxBrd = 0;

// Last label/zz line names for update
string g_lastLblName = "";
string g_lastZZName  = "";

// ============================================================================
// INIT / DEINIT
// ============================================================================
int OnInit()
{
   SetIndexBuffer(0, ZZUpBuf, INDICATOR_CALCULATIONS);
   SetIndexBuffer(1, ZZDnBuf, INDICATOR_CALCULATIONS);
   SetIndexBuffer(2, AuxBuf1, INDICATOR_CALCULATIONS);
   SetIndexBuffer(3, AuxBuf2, INDICATOR_CALCULATIONS);

   IndicatorSetString(INDICATOR_SHORTNAME, "ArpaStruct v1");
   IndicatorSetInteger(INDICATOR_DIGITS, _Digits);

   // Parse retrace mode
   if(InpRetMode_ == "Primero") RetMode = RET_FIRST;
   else if(InpRetMode_ == "Más profundo") RetMode = RET_DEEPEST;
   else RetMode = RET_LAST;

   ResetRetState(g_retHL);
   ResetRetState(g_retLH);

   // Pre-calculate colors
   g_upBoxBg  = ApplyAlpha(InpUpBoxCol, 85);
   g_dnBoxBg  = ApplyAlpha(InpDnBoxCol, 85);
   g_pbBoxBg  = ApplyAlpha(clrYellow, 90);
   g_pbBoxBrd = ApplyAlpha(clrYellow, 30);

   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, "ABS_");
}

// ============================================================================
// HELPERS
// ============================================================================

void ResetRetState(RetState &ret)
{
   ret.firstVal = 0; ret.deepVal = 0; ret.lastVal = 0;
   ret.firstT = 0; ret.deepT = 0; ret.lastT = 0;
   ret.hasFirst = false; ret.hasDeep = false; ret.hasLast = false;
}

void TrackLow(RetState &ret, double val, datetime t)
{
   if(!ret.hasFirst) { ret.firstVal = val; ret.firstT = t; ret.hasFirst = true; }
   if(!ret.hasDeep || val < ret.deepVal) { ret.deepVal = val; ret.deepT = t; ret.hasDeep = true; }
   ret.lastVal = val; ret.lastT = t; ret.hasLast = true;
}

void TrackHigh(RetState &ret, double val, datetime t)
{
   if(!ret.hasFirst) { ret.firstVal = val; ret.firstT = t; ret.hasFirst = true; }
   if(!ret.hasDeep || val > ret.deepVal) { ret.deepVal = val; ret.deepT = t; ret.hasDeep = true; }
   ret.lastVal = val; ret.lastT = t; ret.hasLast = true;
}

double SelectRet(RetState &ret, double fallback)
{
   double v = 0;
   bool has = false;
   switch(RetMode)
   {
      case RET_FIRST:   v = ret.firstVal; has = ret.hasFirst; break;
      case RET_LAST:    v = ret.lastVal;  has = ret.hasLast;  break;
      case RET_DEEPEST: v = ret.deepVal;  has = ret.hasDeep;  break;
   }
   return has ? v : fallback;
}

datetime SelectRetT(RetState &ret, datetime fallback)
{
   datetime t = 0;
   bool has = false;
   switch(RetMode)
   {
      case RET_FIRST:   t = ret.firstT; has = ret.hasFirst; break;
      case RET_LAST:    t = ret.lastT;  has = ret.hasLast;  break;
      case RET_DEEPEST: t = ret.deepT;  has = ret.hasDeep;  break;
   }
   return has ? t : fallback;
}

double ClampBull(double val, double floor_)
{
   return (floor_ == 0) ? val : MathMax(val, floor_);
}

double ClampBear(double val, double ceil_)
{
   return (ceil_ == 0) ? val : MathMin(val, ceil_);
}

// Classification
string ClsHigh(double ph, double ref_)
{
   if(ref_ == 0) return "High";
   return (ph > ref_) ? "HH" : "LH";
}

string ClsLow(double pl, double ref_)
{
   if(ref_ == 0) return "Low";
   return (pl > ref_) ? "HL" : "LL";
}

bool IsHH(string cls) { return (cls == "HH" || cls == "High"); }
bool IsLL(string cls) { return (cls == "LL" || cls == "Low"); }

bool CanBreakUp(double ph, bool frozen, bool hasBox, double top)
{
   return (frozen || !hasBox || ph > top);
}

bool CanBreakDown(double pl, bool frozen, bool hasBox, double bot)
{
   return (frozen || !hasBox || pl < bot);
}

// ============================================================================
// DRAWING
// ============================================================================
color ApplyAlpha(color clr, int alpha)
{
   int r = (int)((clr & 0xFF)        * (255 - alpha) / 255);
   int g = (int)(((clr >> 8) & 0xFF)  * (255 - alpha) / 255);
   int b = (int)(((clr >> 16) & 0xFF) * (255 - alpha) / 255);
   return (color)((b << 16) | (g << 8) | r);
}

void DrawBox(string name, datetime t1, double top, datetime t2, double bot,
             color bgCol, color brdCol, int width = 1, ENUM_LINE_STYLE style = STYLE_SOLID)
{
   if(ObjectFind(0, name) < 0)
   {
      ObjectCreate(0, name, OBJ_RECTANGLE, 0, t1, top, t2, bot);
      ObjectSetInteger(0, name, OBJPROP_FILL, true);
      ObjectSetInteger(0, name, OBJPROP_BACK, true);
      ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
      ObjectSetInteger(0, name, OBJPROP_STYLE, style);
      ObjectSetInteger(0, name, OBJPROP_WIDTH, width);
      ObjectSetInteger(0, name, OBJPROP_COLOR, brdCol);
      ObjectSetInteger(0, name, OBJPROP_BGCOLOR, bgCol);
      return;
   }
   ObjectSetInteger(0, name, OBJPROP_TIME, 0, t1);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, top);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, bot);
   ObjectSetInteger(0, name, OBJPROP_COLOR, brdCol);
   ObjectSetInteger(0, name, OBJPROP_BGCOLOR, bgCol);
}

void DrawLine(string name, datetime t1, double p1, datetime t2, double p2,
              color clr, ENUM_LINE_STYLE style = STYLE_DASH, int width = 1)
{
   if(ObjectFind(0, name) < 0)
   {
      ObjectCreate(0, name, OBJ_TREND, 0, t1, p1, t2, p2);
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
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, p1);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, p2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
}

void DrawLabel(string name, datetime t, double price, string text, color clr,
               ENUM_ANCHOR_POINT anchor = ANCHOR_LOWER)
{
   if(ObjectFind(0, name) >= 0) ObjectDelete(0, name);
   ObjectCreate(0, name, OBJ_TEXT, 0, t, price);
   ObjectSetString(0, name, OBJPROP_TEXT, text);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_FONTSIZE, 7);
   ObjectSetInteger(0, name, OBJPROP_ANCHOR, anchor);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void DrawZZLine(datetime fromT, double fromV, datetime toT, double toV, bool isUp)
{
   if(!InpShowZZ || fromT == 0) return;
   g_zzCount++;
   string name = "ABS_zz_" + IntegerToString(g_zzCount);
   color clr = isUp ? InpZZUpCol : InpZZDnCol;
   DrawLine(name, fromT, fromV, toT, toV, clr, STYLE_SOLID, 2);
   g_lastZZName = name;
}

void DrawHighLabel(int bi, datetime t, double price, string cls)
{
   g_lblCount++;
   string name = "ABS_lbl_" + IntegerToString(g_lblCount);
   bool bull = (cls == "HH" || cls == "High");
   color clr = bull ? InpBullLblCol : InpBearLblCol;
   DrawLabel(name, t, price, cls, clr, ANCHOR_LOWER);
   g_lastLblName = name;
}

void DrawLowLabel(int bi, datetime t, double price, string cls)
{
   g_lblCount++;
   string name = "ABS_lbl_" + IntegerToString(g_lblCount);
   bool bull = (cls == "HL");
   color clr = bull ? InpBullLblCol : InpBearLblCol;
   DrawLabel(name, t, price, cls, clr, ANCHOR_UPPER);
   g_lastLblName = name;
}

// ============================================================================
// BOX LIFECYCLE
// ============================================================================

void FreezeBox(string boxN, string midN, datetime rightT)
{
   if(boxN != "" && ObjectFind(0, boxN) >= 0)
   {
      ObjectSetInteger(0, boxN, OBJPROP_TIME, 1, rightT);
   }
   if(midN != "" && ObjectFind(0, midN) >= 0)
   {
      ObjectSetInteger(0, midN, OBJPROP_TIME, 1, rightT);
   }
}

void ExtendBox(string boxN, string midN, datetime rightT)
{
   if(boxN != "" && ObjectFind(0, boxN) >= 0)
   {
      ObjectSetInteger(0, boxN, OBJPROP_TIME, 1, rightT);
   }
   if(midN != "" && ObjectFind(0, midN) >= 0)
   {
      ObjectSetInteger(0, midN, OBJPROP_TIME, 1, rightT);
   }
}

void DeleteBox(string boxN, string midN)
{
   if(boxN != "" && ObjectFind(0, boxN) >= 0) ObjectDelete(0, boxN);
   if(midN != "" && ObjectFind(0, midN) >= 0) ObjectDelete(0, midN);
}

void CreateNewBox(datetime left, double top, datetime right, double bot, bool isBull,
                  string &outBoxN, string &outMidN)
{
   g_objCount++;
   outBoxN = "ABS_box_" + IntegerToString(g_objCount);
   outMidN = "ABS_mid_" + IntegerToString(g_objCount);

   color brdCol = isBull ? InpUpBrdCol : InpDnBrdCol;
   color bgCol  = isBull ? g_upBoxBg : g_dnBoxBg;
   DrawBox(outBoxN, left, top, right, bot, bgCol, brdCol);

   if(InpShow50)
   {
      double midV = bot + (top - bot) * 0.5;
      DrawLine(outMidN, left, midV, right, midV, InpCol50, STYLE_DASH, 1);
   }
}

// ============================================================================
// BULL/BEAR RETRACE HELPERS
// ============================================================================
void BullRetrace(double &outVal, datetime &outT)
{
   double fb = (g_activeBot != 0) ? g_activeBot : g_swL;
   double v = ClampBull(SelectRet(g_retHL, fb), g_activeBot);
   datetime t = SelectRetT(g_retHL, g_swLt);
   outVal = v;
   outT = t;
}

void BearRetrace(double &outVal, datetime &outT)
{
   double fb = (g_activeTop != 0) ? g_activeTop : g_swH;
   double v = ClampBear(SelectRet(g_retLH, fb), g_activeTop);
   datetime t = SelectRetT(g_retLH, g_swHt);
   outVal = v;
   outT = t;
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
   if(rates_total < InpLb * 2 + 1) return 0;

   int begin = 0;
   if(prev_calculated == 0)
   {
      // Reset all state
      g_dir = 0; g_swH = 0; g_swHt = 0; g_swHbi = 0;
      g_swL = 0; g_swLt = 0; g_swLbi = 0;
      g_swHprev = 0; g_swLprev = 0;
      g_activeBoxName = ""; g_activeMidName = "";
      g_activeTop = 0; g_activeBot = 0;
      g_boxFrozen = true; g_boxBaseVal = 0; g_boxBaseT = 0;
      g_hasPrevHH = false; g_hasPrevLL = false;
      g_prevHH = 0; g_prevHHt = 0; g_prevLL = 0; g_prevLLt = 0;
      ResetRetState(g_retHL); ResetRetState(g_retLH);
      g_objCount = 0; g_zzCount = 0; g_lblCount = 0; g_abCount = 0; g_pbCount = 0;
      g_abSize = 0; g_pbSize = 0; g_pbStep = 0;
      g_lastLblName = ""; g_lastZZName = "";
      ObjectsDeleteAll(0, "ABS_");
      begin = InpLb;
      if(InpMaxBars > 0 && rates_total > InpMaxBars)
         begin = MathMax(begin, rates_total - InpMaxBars);
   }
   else
   {
      begin = prev_calculated - 1;
   }

   for(int i = begin; i < rates_total; i++)
   {
      // Skip forming bar
      if(i == rates_total - 1 && prev_calculated > 0) break;

      datetime barTime = time[i];
      int idx = i - InpLb;
      if(idx < 0) continue;

      // ── Detect pivots with delay ──
      double ph = 0;
      double pl = 0;
      bool hasPH = false;
      bool hasPL = false;

      // Check pivot high at [idx]
      if(idx >= InpLb && idx + InpLb < rates_total)
      {
         double pivH = high[idx];
         bool isHighest = true;
         for(int j = idx - InpLb; j <= idx + InpLb; j++)
         {
            if(j == idx) continue;
            if(high[j] > pivH) { isHighest = false; break; }
         }
         if(isHighest) { ph = pivH; hasPH = true; }
      }

      // Check pivot low at [idx]
      if(idx >= InpLb && idx + InpLb < rates_total)
      {
         double pivL = low[idx];
         bool isLowest = true;
         for(int j = idx - InpLb; j <= idx + InpLb; j++)
         {
            if(j == idx) continue;
            if(low[j] < pivL) { isLowest = false; break; }
         }
         if(isLowest) { pl = pivL; hasPL = true; }
      }

      datetime pivT = time[idx];
      int pivBI = idx;

      // ── Debug: Raw pivots ──
      if(InpShowRaw)
      {
         if(hasPH)
         {
            g_lblCount++;
            DrawLabel("ABS_raw_" + IntegerToString(g_lblCount), pivT, ph, "▼",
                      clrYellow, ANCHOR_LOWER);
         }
         if(hasPL)
         {
            g_lblCount++;
            DrawLabel("ABS_raw_" + IntegerToString(g_lblCount), pivT, pl, "▲",
                      clrYellow, ANCHOR_UPPER);
         }
      }

      // ============================================================
      // PIVOT HIGH PROCESSING
      // ============================================================
      if(hasPH)
      {
         if(g_dir == 0)
         {
            // Init
            g_swH = ph; g_swHt = pivT; g_swHbi = pivBI;
            g_dir = 1;
            if(g_lastLblName != "") { ObjectDelete(0, g_lastLblName); g_lastLblName = ""; }
            if(g_lastZZName != "")  { ObjectDelete(0, g_lastZZName); g_lastZZName = ""; }
            if(InpShowLabels) DrawHighLabel(pivBI, pivT, ph, "High");
         }
         else if(g_dir == -1)
         {
            // Alternante: LOW → HIGH
            string cls = ClsHigh(ph, g_swH);
            bool isHH_ = IsHH(cls);
            if(InpShowLabels) DrawHighLabel(pivBI, pivT, ph, cls);
            DrawZZLine(g_swLt, g_swL, pivT, ph, true);

            if(isHH_)
            {
               g_prevHH = ph; g_prevHHt = pivT; g_hasPrevHH = true;
               if(CanBreakUp(ph, g_boxFrozen, g_activeBoxName != "", g_activeTop))
               {
                  double bVal = 0; datetime bT = 0;
                  BullRetrace(bVal, bT);
                  if(g_activeBoxName != "" && !g_boxFrozen)
                  {
                     FreezeBox(g_activeBoxName, g_activeMidName, pivT);
                     g_boxFrozen = true;
                  }
                  if(InpShowBoxes && bT != 0)
                  {
                     CreateNewBox(bT, ph, pivT, bVal, true, g_activeBoxName, g_activeMidName);
                     g_activeTop = ph; g_activeBot = bVal;
                     g_boxFrozen = false;
                     g_boxBaseVal = bVal; g_boxBaseT = bT;
                  }
                  ResetRetState(g_retHL);
                  ResetRetState(g_retLH);
               }
               else
               {
                  TrackHigh(g_retLH, ph, pivT);
               }
            }
            else
            {
               TrackHigh(g_retLH, ph, pivT);
            }
            g_swHprev = g_swH;
            g_swH = ph; g_swHt = pivT; g_swHbi = pivBI;
            g_dir = 1;
         }
         else // dir == 1, consecutive high
         {
            if(ph >= g_swH)
            {
               string cls = ClsHigh(ph, g_swHprev);
               bool isHH_ = IsHH(cls);
               // Delete previous label/ZZ
               if(g_lastLblName != "") { ObjectDelete(0, g_lastLblName); g_lastLblName = ""; }
               if(g_lastZZName != "")  { ObjectDelete(0, g_lastZZName); g_lastZZName = ""; }
               if(InpShowLabels) DrawHighLabel(pivBI, pivT, ph, cls);
               DrawZZLine(g_swLt, g_swL, pivT, ph, true);

               if(isHH_)
               {
                  g_prevHH = ph; g_prevHHt = pivT; g_hasPrevHH = true;
                  if(CanBreakUp(ph, g_boxFrozen, g_activeBoxName != "", g_activeTop))
                  {
                     if(g_activeBoxName != "" && g_boxBaseT != 0)
                     {
                        // REPLACE: same base, new top
                        DeleteBox(g_activeBoxName, g_activeMidName);
                        CreateNewBox(g_boxBaseT, ph, pivT, g_boxBaseVal, true,
                                     g_activeBoxName, g_activeMidName);
                        g_activeTop = ph;
                     }
                     else
                     {
                        double bVal = 0; datetime bT = 0;
                        BullRetrace(bVal, bT);
                        if(g_activeBoxName != "" && !g_boxFrozen)
                        {
                           FreezeBox(g_activeBoxName, g_activeMidName, pivT);
                           g_boxFrozen = true;
                        }
                        if(InpShowBoxes && bT != 0)
                        {
                           CreateNewBox(bT, ph, pivT, bVal, true,
                                        g_activeBoxName, g_activeMidName);
                           g_activeTop = ph; g_activeBot = bVal;
                           g_boxFrozen = false;
                           g_boxBaseVal = bVal; g_boxBaseT = bT;
                        }
                        ResetRetState(g_retHL);
                        ResetRetState(g_retLH);
                     }
                  }
                  else
                  {
                     TrackHigh(g_retLH, ph, pivT);
                  }
               }
               else
               {
                  TrackHigh(g_retLH, ph, pivT);
               }
               g_swH = ph; g_swHt = pivT; g_swHbi = pivBI;
            }
            else
            {
               TrackHigh(g_retLH, ph, pivT);
            }
         }
      }

      // ============================================================
      // PIVOT LOW PROCESSING
      // ============================================================
      if(hasPL)
      {
         if(g_dir == 0)
         {
            g_swL = pl; g_swLt = pivT; g_swLbi = pivBI;
            g_dir = -1;
            if(g_lastLblName != "") { ObjectDelete(0, g_lastLblName); g_lastLblName = ""; }
            if(g_lastZZName != "")  { ObjectDelete(0, g_lastZZName); g_lastZZName = ""; }
            if(InpShowLabels) DrawLowLabel(pivBI, pivT, pl, "Low");
         }
         else if(g_dir == 1)
         {
            // Alternante: HIGH → LOW
            string cls = ClsLow(pl, g_swL);
            bool isLL_ = IsLL(cls);
            if(InpShowLabels) DrawLowLabel(pivBI, pivT, pl, cls);
            DrawZZLine(g_swHt, g_swH, pivT, pl, false);

            if(isLL_)
            {
               g_prevLL = pl; g_prevLLt = pivT; g_hasPrevLL = true;
               if(CanBreakDown(pl, g_boxFrozen, g_activeBoxName != "", g_activeBot))
               {
                  double bVal = 0; datetime bT = 0;
                  BearRetrace(bVal, bT);
                  if(g_activeBoxName != "" && !g_boxFrozen)
                  {
                     FreezeBox(g_activeBoxName, g_activeMidName, pivT);
                     g_boxFrozen = true;
                  }
                  if(InpShowBoxes && bT != 0)
                  {
                     CreateNewBox(bT, bVal, pivT, pl, false,
                                  g_activeBoxName, g_activeMidName);
                     g_activeTop = bVal; g_activeBot = pl;
                     g_boxFrozen = false;
                     g_boxBaseVal = bVal; g_boxBaseT = bT;
                  }
                  ResetRetState(g_retHL);
                  ResetRetState(g_retLH);
               }
               else
               {
                  TrackLow(g_retHL, pl, pivT);
               }
            }
            else
            {
               TrackLow(g_retHL, pl, pivT);
            }
            g_swLprev = g_swL;
            g_swL = pl; g_swLt = pivT; g_swLbi = pivBI;
            g_dir = -1;
         }
         else // dir == -1, consecutive low
         {
            if(pl <= g_swL)
            {
               string cls = ClsLow(pl, g_swLprev);
               bool isLL_ = IsLL(cls);
               if(g_lastLblName != "") { ObjectDelete(0, g_lastLblName); g_lastLblName = ""; }
               if(g_lastZZName != "")  { ObjectDelete(0, g_lastZZName); g_lastZZName = ""; }
               if(InpShowLabels) DrawLowLabel(pivBI, pivT, pl, cls);
               DrawZZLine(g_swHt, g_swH, pivT, pl, false);

               if(isLL_)
               {
                  g_prevLL = pl; g_prevLLt = pivT; g_hasPrevLL = true;
                  if(CanBreakDown(pl, g_boxFrozen, g_activeBoxName != "", g_activeBot))
                  {
                     if(g_activeBoxName != "" && g_boxBaseT != 0)
                     {
                        DeleteBox(g_activeBoxName, g_activeMidName);
                        CreateNewBox(g_boxBaseT, g_boxBaseVal, pivT, pl, false,
                                     g_activeBoxName, g_activeMidName);
                        g_activeBot = pl;
                     }
                     else
                     {
                        double bVal = 0; datetime bT = 0;
                        BearRetrace(bVal, bT);
                        if(g_activeBoxName != "" && !g_boxFrozen)
                        {
                           FreezeBox(g_activeBoxName, g_activeMidName, pivT);
                           g_boxFrozen = true;
                        }
                        if(InpShowBoxes && bT != 0)
                        {
                           CreateNewBox(bT, bVal, pivT, pl, false,
                                        g_activeBoxName, g_activeMidName);
                           g_activeTop = bVal; g_activeBot = pl;
                           g_boxFrozen = false;
                           g_boxBaseVal = bVal; g_boxBaseT = bT;
                        }
                        ResetRetState(g_retHL);
                        ResetRetState(g_retLH);
                     }
                  }
                  else
                  {
                     TrackLow(g_retHL, pl, pivT);
                  }
               }
               else
               {
                  TrackLow(g_retHL, pl, pivT);
               }
               g_swL = pl; g_swLt = pivT; g_swLbi = pivBI;
            }
            else
            {
               TrackLow(g_retHL, pl, pivT);
            }
         }
      }

      // ============================================================
      // EXTEND / FREEZE ACTIVE BOX
      // ============================================================
      if(g_activeBoxName != "" && !g_boxFrozen)
      {
         ExtendBox(g_activeBoxName, g_activeMidName, barTime);
         if(high[i] > g_activeTop || low[i] < g_activeBot)
         {
            g_boxFrozen = true;
         }
      }

      // ============================================================
      // DEBUG: AB Lines
      // ============================================================
      if(InpShowAB)
      {
         int abSizeBefore = g_abSize;
         if(hasPH && g_abSize < MAX_AB_LINES)
         {
            g_abCount++;
            string abN = "ABS_ab_" + IntegerToString(g_abCount);
            DrawLine(abN, pivT, ph, barTime, ph, InpAbActiveCol, STYLE_DOT, 1);
            g_abNames[g_abSize] = abN;
            g_abLevels[g_abSize] = ph;
            g_abIsSupp[g_abSize] = false;
            g_abSize++;
         }
         if(hasPL && g_abSize < MAX_AB_LINES)
         {
            g_abCount++;
            string abN = "ABS_ab_" + IntegerToString(g_abCount);
            DrawLine(abN, pivT, pl, barTime, pl, InpAbActiveCol, STYLE_DOT, 1);
            g_abNames[g_abSize] = abN;
            g_abLevels[g_abSize] = pl;
            g_abIsSupp[g_abSize] = true;
            g_abSize++;
         }

         // Extend / break AB lines (skip newly-created to avoid instant break)
         for(int k = abSizeBefore - 1; k >= 0; k--)
         {
            ObjectSetInteger(0, g_abNames[k], OBJPROP_TIME, 1, barTime);

            bool broken = g_abIsSupp[k] ? (low[i] < g_abLevels[k]) : (high[i] > g_abLevels[k]);
            if(broken)
            {
               ObjectSetInteger(0, g_abNames[k], OBJPROP_COLOR, InpAbBrokenCol);
               // Swap-with-last removal O(1)
               g_abSize--;
               if(k < g_abSize)
               {
                  g_abNames[k]  = g_abNames[g_abSize];
                  g_abLevels[k] = g_abLevels[g_abSize];
                  g_abIsSupp[k] = g_abIsSupp[g_abSize];
               }
            }
         }
      }

      // ============================================================
      // DEBUG: Pivot Boxes
      // ============================================================
      if(InpShowPB)
      {
         if(hasPH)
         {
            if(g_pbStep == 0)
            {
               g_pbVal1 = ph; g_pbT1 = pivT; g_pbIsHigh = true; g_pbStep = 1;
            }
            else if(g_pbIsHigh)
            {
               g_pbVal1 = ph; g_pbT1 = pivT;
            }
            else if(g_pbSize < MAX_PB_BOXES)
            {
               double _top = MathMax(g_pbVal1, ph);
               double _bot = MathMin(g_pbVal1, ph);
               g_pbCount++;
               string pbN = "ABS_pb_" + IntegerToString(g_pbCount);
               DrawBox(pbN, g_pbT1, _top, barTime, _bot,
                       g_pbBoxBg, g_pbBoxBrd, 1, STYLE_DOT);
               g_pbNames[g_pbSize] = pbN;
               g_pbTops[g_pbSize] = _top;
               g_pbBots[g_pbSize] = _bot;
               g_pbSize++;
               g_pbVal1 = ph; g_pbT1 = pivT; g_pbIsHigh = true;
            }
         }
         if(hasPL)
         {
            if(g_pbStep == 0)
            {
               g_pbVal1 = pl; g_pbT1 = pivT; g_pbIsHigh = false; g_pbStep = 1;
            }
            else if(!g_pbIsHigh)
            {
               g_pbVal1 = pl; g_pbT1 = pivT;
            }
            else if(g_pbSize < MAX_PB_BOXES)
            {
               double _top = MathMax(g_pbVal1, pl);
               double _bot = MathMin(g_pbVal1, pl);
               g_pbCount++;
               string pbN = "ABS_pb_" + IntegerToString(g_pbCount);
               DrawBox(pbN, g_pbT1, _top, barTime, _bot,
                       g_pbBoxBg, g_pbBoxBrd, 1, STYLE_DOT);
               g_pbNames[g_pbSize] = pbN;
               g_pbTops[g_pbSize] = _top;
               g_pbBots[g_pbSize] = _bot;
               g_pbSize++;
               g_pbVal1 = pl; g_pbT1 = pivT; g_pbIsHigh = false;
            }
         }

         // Extend / freeze PB boxes
         for(int k = g_pbSize - 1; k >= 0; k--)
         {
            ObjectSetInteger(0, g_pbNames[k], OBJPROP_TIME, 1, barTime);
            if(high[i] > g_pbTops[k] || low[i] < g_pbBots[k])
            {
               // Swap-with-last removal O(1)
               g_pbSize--;
               if(k < g_pbSize)
               {
                  g_pbNames[k] = g_pbNames[g_pbSize];
                  g_pbTops[k]  = g_pbTops[g_pbSize];
                  g_pbBots[k]  = g_pbBots[g_pbSize];
               }
            }
         }
      }

   } // end bar loop

   return(rates_total);
}
//+------------------------------------------------------------------+
