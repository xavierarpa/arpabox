//+------------------------------------------------------------------+
//| ArpaBox_StructureBoxes.mq5                                       |
//| Arpa Structure Boxes — Standalone                                |
//| ZigZag + HH/HL/LH/LL + Structure Boxes                          |
//| Split from ArpaBox_StructureBoxes_v1.mq5                         |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property link      ""
#property version   "1.00"
#property indicator_chart_window
#property indicator_buffers 4
#property indicator_plots   2

#property indicator_label1  "ZZ Up"
#property indicator_type1   DRAW_NONE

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

input group "▸ Performance"
input int    InpMaxBars      = 5000;        // Max barras a procesar (0 = todas)

// ============================================================================
// RETRACE MODE ENUM
// ============================================================================
enum ENUM_RET_MODE { RET_FIRST, RET_LAST, RET_DEEPEST };

ENUM_RET_MODE RetMode;

// ============================================================================
// BUFFERS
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
int    g_dir     = 0;
double g_swH     = 0;
datetime g_swHt  = 0;
int    g_swHbi   = 0;
double g_swL     = 0;
datetime g_swLt  = 0;
int    g_swLbi   = 0;
double g_swHprev = 0;
double g_swLprev = 0;

string g_activeBoxName = "";
string g_activeMidName = "";
double g_activeTop     = 0;
double g_activeBot     = 0;
bool   g_boxFrozen     = true;
double g_boxBaseVal    = 0;
datetime g_boxBaseT    = 0;

double   g_prevHH  = 0;
datetime g_prevHHt = 0;
double   g_prevLL  = 0;
datetime g_prevLLt = 0;
bool     g_hasPrevHH = false;
bool     g_hasPrevLL = false;

RetState g_retHL;
RetState g_retLH;

int g_objCount = 0;
int g_zzCount  = 0;
int g_lblCount = 0;

string g_lastLblName = "";
string g_lastZZName  = "";

// Cached colors
color g_upBoxBg = 0;
color g_dnBoxBg = 0;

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

   if(InpRetMode_ == "Primero") RetMode = RET_FIRST;
   else if(InpRetMode_ == "Más profundo") RetMode = RET_DEEPEST;
   else RetMode = RET_LAST;

   ResetRetState(g_retHL);
   ResetRetState(g_retLH);

   g_upBoxBg = ApplyAlpha(InpUpBoxCol, 85);
   g_dnBoxBg = ApplyAlpha(InpDnBoxCol, 85);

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
      ObjectSetInteger(0, boxN, OBJPROP_TIME, 1, rightT);
   if(midN != "" && ObjectFind(0, midN) >= 0)
      ObjectSetInteger(0, midN, OBJPROP_TIME, 1, rightT);
}

void ExtendBox(string boxN, string midN, datetime rightT)
{
   if(boxN != "" && ObjectFind(0, boxN) >= 0)
      ObjectSetInteger(0, boxN, OBJPROP_TIME, 1, rightT);
   if(midN != "" && ObjectFind(0, midN) >= 0)
      ObjectSetInteger(0, midN, OBJPROP_TIME, 1, rightT);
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
      g_dir = 0; g_swH = 0; g_swHt = 0; g_swHbi = 0;
      g_swL = 0; g_swLt = 0; g_swLbi = 0;
      g_swHprev = 0; g_swLprev = 0;
      g_activeBoxName = ""; g_activeMidName = "";
      g_activeTop = 0; g_activeBot = 0;
      g_boxFrozen = true; g_boxBaseVal = 0; g_boxBaseT = 0;
      g_hasPrevHH = false; g_hasPrevLL = false;
      g_prevHH = 0; g_prevHHt = 0; g_prevLL = 0; g_prevLLt = 0;
      ResetRetState(g_retHL); ResetRetState(g_retLH);
      g_objCount = 0; g_zzCount = 0; g_lblCount = 0;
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
      if(i == rates_total - 1 && prev_calculated > 0) break;

      datetime barTime = time[i];
      int idx = i - InpLb;
      if(idx < 0) continue;

      // ── Detect pivots with delay ──
      double ph = 0;
      double pl = 0;
      bool hasPH = false;
      bool hasPL = false;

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
            g_swH = ph; g_swHt = pivT; g_swHbi = pivBI;
            g_dir = 1;
            if(g_lastLblName != "") { ObjectDelete(0, g_lastLblName); g_lastLblName = ""; }
            if(g_lastZZName != "")  { ObjectDelete(0, g_lastZZName); g_lastZZName = ""; }
            if(InpShowLabels) DrawHighLabel(pivBI, pivT, ph, "High");
         }
         else if(g_dir == -1)
         {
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
         else
         {
            if(ph >= g_swH)
            {
               string cls = ClsHigh(ph, g_swHprev);
               bool isHH_ = IsHH(cls);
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
         else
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

   } // end bar loop

   return(rates_total);
}
//+------------------------------------------------------------------+
