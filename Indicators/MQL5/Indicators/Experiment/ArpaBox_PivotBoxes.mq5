//+------------------------------------------------------------------+
//| ArpaBox_PivotBoxes.mq5                                           |
//| Arpa Pivot Boxes — Standalone                                    |
//| Boxes between consecutive high-low pivot pairs                   |
//| Split from ArpaBox_StructureBoxes_v1.mq5                         |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property link      ""
#property version   "1.00"
#property indicator_chart_window
#property indicator_buffers 4
#property indicator_plots   2

#property indicator_label1  "PB Up"
#property indicator_type1   DRAW_NONE
#property indicator_label2  "PB Down"
#property indicator_type2   DRAW_NONE

// ============================================================================
// INPUTS
// ============================================================================
input group "▸ Structure"
input int    InpLb          = 1;            // Swing Lookback

input group "▸ Style"
input color  InpPbCol       = clrYellow;    // Pivot Box color

input group "▸ Performance"
input int    InpMaxBars      = 5000;        // Max barras a procesar (0 = todas)

// ============================================================================
// BUFFERS
// ============================================================================
double Buf1[], Buf2[], Buf3[], Buf4[];

// ============================================================================
// PB TRACKING
// ============================================================================
#define MAX_PB_BOXES 200
string   g_pbNames[MAX_PB_BOXES];
double   g_pbTops[MAX_PB_BOXES];
double   g_pbBots[MAX_PB_BOXES];
int      g_pbSize  = 0;
int      g_pbCount = 0;

// Step machine state
int      g_pbStep   = 0;
bool     g_pbIsHigh = false;
double   g_pbVal1   = 0;
datetime g_pbT1     = 0;

// Cached colors
color g_pbBoxBg  = 0;
color g_pbBoxBrd = 0;

// ============================================================================
// INIT / DEINIT
// ============================================================================
int OnInit()
{
   SetIndexBuffer(0, Buf1, INDICATOR_CALCULATIONS);
   SetIndexBuffer(1, Buf2, INDICATOR_CALCULATIONS);
   SetIndexBuffer(2, Buf3, INDICATOR_CALCULATIONS);
   SetIndexBuffer(3, Buf4, INDICATOR_CALCULATIONS);
   IndicatorSetString(INDICATOR_SHORTNAME, "ArpaPB v1");
   IndicatorSetInteger(INDICATOR_DIGITS, _Digits);

   g_pbBoxBg  = ApplyAlpha(InpPbCol, 90);
   g_pbBoxBrd = ApplyAlpha(InpPbCol, 30);

   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, "ABPB_");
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
      g_pbSize = 0; g_pbCount = 0;
      g_pbStep = 0; g_pbIsHigh = false;
      g_pbVal1 = 0; g_pbT1 = 0;
      ObjectsDeleteAll(0, "ABPB_");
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
      // CREATE PIVOT BOXES (step machine)
      // ============================================================
      if(hasPH)
      {
         if(g_pbStep == 0)
         {
            g_pbVal1 = ph; g_pbT1 = pivT; g_pbIsHigh = true; g_pbStep = 1;
         }
         else if(g_pbIsHigh)
         {
            // Consecutive same direction — update
            g_pbVal1 = ph; g_pbT1 = pivT;
         }
         else if(g_pbSize < MAX_PB_BOXES)
         {
            // Alternating: create box between previous low and this high
            double _top = MathMax(g_pbVal1, ph);
            double _bot = MathMin(g_pbVal1, ph);
            g_pbCount++;
            string pbN = "ABPB_" + IntegerToString(g_pbCount);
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
            // Consecutive same direction — update
            g_pbVal1 = pl; g_pbT1 = pivT;
         }
         else if(g_pbSize < MAX_PB_BOXES)
         {
            // Alternating: create box between previous high and this low
            double _top = MathMax(g_pbVal1, pl);
            double _bot = MathMin(g_pbVal1, pl);
            g_pbCount++;
            string pbN = "ABPB_" + IntegerToString(g_pbCount);
            DrawBox(pbN, g_pbT1, _top, barTime, _bot,
                    g_pbBoxBg, g_pbBoxBrd, 1, STYLE_DOT);
            g_pbNames[g_pbSize] = pbN;
            g_pbTops[g_pbSize] = _top;
            g_pbBots[g_pbSize] = _bot;
            g_pbSize++;
            g_pbVal1 = pl; g_pbT1 = pivT; g_pbIsHigh = false;
         }
      }

      // ============================================================
      // EXTEND / FREEZE PB BOXES
      // ============================================================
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

   } // end bar loop

   return(rates_total);
}
//+------------------------------------------------------------------+
