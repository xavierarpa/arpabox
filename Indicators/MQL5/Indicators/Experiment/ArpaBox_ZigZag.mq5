//+------------------------------------------------------------------+
//| ArpaBox_ZigZag.mq5                                               |
//| Arpa ZigZag — Standalone                                         |
//| ZigZag lines + HH/HL/LH/LL classification labels                |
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
input bool   InpShowRaw     = false;        // Raw pivots (debug)

input group "▸ Style"
input color  InpZZUpCol     = clrTeal;      // ZigZag Up
input color  InpZZDnCol     = clrRed;       // ZigZag Down
input color  InpBullLblCol  = clrTeal;      // HH/HL label
input color  InpBearLblCol  = clrRed;       // LH/LL label

input group "▸ Performance"
input int    InpMaxBars      = 5000;        // Max barras a procesar (0 = todas)

// ============================================================================
// BUFFERS
// ============================================================================
double ZZUpBuf[], ZZDnBuf[], AuxBuf1[], AuxBuf2[];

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

int g_zzCount  = 0;
int g_lblCount = 0;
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
   IndicatorSetString(INDICATOR_SHORTNAME, "ArpaZZ v1");
   IndicatorSetInteger(INDICATOR_DIGITS, _Digits);
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, "ABZZ_");
}

// ============================================================================
// HELPERS
// ============================================================================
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

// ============================================================================
// DRAWING
// ============================================================================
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
   string name = "ABZZ_zz_" + IntegerToString(g_zzCount);
   color clr = isUp ? InpZZUpCol : InpZZDnCol;
   DrawLine(name, fromT, fromV, toT, toV, clr, STYLE_SOLID, 2);
   g_lastZZName = name;
}

void DrawHighLabel(int bi, datetime t, double price, string cls)
{
   g_lblCount++;
   string name = "ABZZ_lbl_" + IntegerToString(g_lblCount);
   bool bull = (cls == "HH" || cls == "High");
   color clr = bull ? InpBullLblCol : InpBearLblCol;
   DrawLabel(name, t, price, cls, clr, ANCHOR_LOWER);
   g_lastLblName = name;
}

void DrawLowLabel(int bi, datetime t, double price, string cls)
{
   g_lblCount++;
   string name = "ABZZ_lbl_" + IntegerToString(g_lblCount);
   bool bull = (cls == "HL");
   color clr = bull ? InpBullLblCol : InpBearLblCol;
   DrawLabel(name, t, price, cls, clr, ANCHOR_UPPER);
   g_lastLblName = name;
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
      g_zzCount = 0; g_lblCount = 0;
      g_lastLblName = ""; g_lastZZName = "";
      ObjectsDeleteAll(0, "ABZZ_");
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
      double ph = 0, pl = 0;
      bool hasPH = false, hasPL = false;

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
            DrawLabel("ABZZ_raw_" + IntegerToString(g_lblCount), pivT, ph, "▼",
                      clrYellow, ANCHOR_LOWER);
         }
         if(hasPL)
         {
            g_lblCount++;
            DrawLabel("ABZZ_raw_" + IntegerToString(g_lblCount), pivT, pl, "▲",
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
            // Alternating: LOW → HIGH
            string cls = ClsHigh(ph, g_swH);
            if(InpShowLabels) DrawHighLabel(pivBI, pivT, ph, cls);
            DrawZZLine(g_swLt, g_swL, pivT, ph, true);
            g_swHprev = g_swH;
            g_swH = ph; g_swHt = pivT; g_swHbi = pivBI;
            g_dir = 1;
         }
         else // dir == 1, consecutive high
         {
            if(ph >= g_swH)
            {
               string cls = ClsHigh(ph, g_swHprev);
               if(g_lastLblName != "") { ObjectDelete(0, g_lastLblName); g_lastLblName = ""; }
               if(g_lastZZName != "")  { ObjectDelete(0, g_lastZZName); g_lastZZName = ""; }
               if(InpShowLabels) DrawHighLabel(pivBI, pivT, ph, cls);
               DrawZZLine(g_swLt, g_swL, pivT, ph, true);
               g_swH = ph; g_swHt = pivT; g_swHbi = pivBI;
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
            // Alternating: HIGH → LOW
            string cls = ClsLow(pl, g_swL);
            if(InpShowLabels) DrawLowLabel(pivBI, pivT, pl, cls);
            DrawZZLine(g_swHt, g_swH, pivT, pl, false);
            g_swLprev = g_swL;
            g_swL = pl; g_swLt = pivT; g_swLbi = pivBI;
            g_dir = -1;
         }
         else // dir == -1, consecutive low
         {
            if(pl <= g_swL)
            {
               string cls = ClsLow(pl, g_swLprev);
               if(g_lastLblName != "") { ObjectDelete(0, g_lastLblName); g_lastLblName = ""; }
               if(g_lastZZName != "")  { ObjectDelete(0, g_lastZZName); g_lastZZName = ""; }
               if(InpShowLabels) DrawLowLabel(pivBI, pivT, pl, cls);
               DrawZZLine(g_swHt, g_swH, pivT, pl, false);
               g_swL = pl; g_swLt = pivT; g_swLbi = pivBI;
            }
         }
      }

   } // end bar loop

   return(rates_total);
}
//+------------------------------------------------------------------+
