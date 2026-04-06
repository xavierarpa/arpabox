//+------------------------------------------------------------------+
//| ArpaBox_ABLevels.mq5                                             |
//| Arpa AB Levels — Standalone                                      |
//| Horizontal S/R lines at each pivot, extend until broken          |
//| Split from ArpaBox_StructureBoxes_v1.mq5                         |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property link      ""
#property version   "1.00"
#property indicator_chart_window
#property indicator_buffers 4
#property indicator_plots   2

#property indicator_label1  "AB Up"
#property indicator_type1   DRAW_NONE
#property indicator_label2  "AB Down"
#property indicator_type2   DRAW_NONE

// ============================================================================
// INPUTS
// ============================================================================
input group "▸ Structure"
input int    InpLb          = 1;            // Swing Lookback

input group "▸ Style"
input color  InpAbActiveCol = clrOrange;    // AB activo
input color  InpAbBrokenCol = clrGray;      // AB roto

input group "▸ Performance"
input int    InpMaxBars      = 5000;        // Max barras a procesar (0 = todas)

// ============================================================================
// BUFFERS
// ============================================================================
double Buf1[], Buf2[], Buf3[], Buf4[];

// ============================================================================
// AB TRACKING
// ============================================================================
#define MAX_AB_LINES 500
string   g_abNames[MAX_AB_LINES];
double   g_abLevels[MAX_AB_LINES];
bool     g_abIsSupp[MAX_AB_LINES];
int      g_abSize  = 0;
int      g_abCount = 0;

// ============================================================================
// INIT / DEINIT
// ============================================================================
int OnInit()
{
   SetIndexBuffer(0, Buf1, INDICATOR_CALCULATIONS);
   SetIndexBuffer(1, Buf2, INDICATOR_CALCULATIONS);
   SetIndexBuffer(2, Buf3, INDICATOR_CALCULATIONS);
   SetIndexBuffer(3, Buf4, INDICATOR_CALCULATIONS);
   IndicatorSetString(INDICATOR_SHORTNAME, "ArpaAB v1");
   IndicatorSetInteger(INDICATOR_DIGITS, _Digits);
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, "ABAB_");
}

// ============================================================================
// DRAWING
// ============================================================================
void DrawLine(string name, datetime t1, double p1, datetime t2, double p2,
              color clr, ENUM_LINE_STYLE style = STYLE_DOT, int width = 1)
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
      g_abSize = 0; g_abCount = 0;
      ObjectsDeleteAll(0, "ABAB_");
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

      // ============================================================
      // CREATE AB LINES
      // ============================================================
      int abSizeBefore = g_abSize;

      if(hasPH && g_abSize < MAX_AB_LINES)
      {
         g_abCount++;
         string abN = "ABAB_" + IntegerToString(g_abCount);
         DrawLine(abN, pivT, ph, barTime, ph, InpAbActiveCol, STYLE_DOT, 1);
         g_abNames[g_abSize] = abN;
         g_abLevels[g_abSize] = ph;
         g_abIsSupp[g_abSize] = false;
         g_abSize++;
      }

      if(hasPL && g_abSize < MAX_AB_LINES)
      {
         g_abCount++;
         string abN = "ABAB_" + IntegerToString(g_abCount);
         DrawLine(abN, pivT, pl, barTime, pl, InpAbActiveCol, STYLE_DOT, 1);
         g_abNames[g_abSize] = abN;
         g_abLevels[g_abSize] = pl;
         g_abIsSupp[g_abSize] = true;
         g_abSize++;
      }

      // ============================================================
      // EXTEND / BREAK AB LINES (skip newly-created)
      // ============================================================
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

   } // end bar loop

   return(rates_total);
}
//+------------------------------------------------------------------+
