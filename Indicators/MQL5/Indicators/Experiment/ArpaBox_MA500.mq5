//+------------------------------------------------------------------+
//| ArpaBox_MA500.mq5                                                |
//| Arpa MA 500 — Standalone                                         |
//| Split from ArpaBox_Indicator_v1.mq5                              |
//+------------------------------------------------------------------+
#property copyright "ArpaBox"
#property link      ""
#property version   "1.00"
#property indicator_chart_window
#property indicator_buffers 1
#property indicator_plots   1

#property indicator_label1  "MA500"
#property indicator_type1   DRAW_LINE
#property indicator_color1  clrWhite
#property indicator_style1  STYLE_SOLID
#property indicator_width1  2

// ============================================================================
// INPUTS
// ============================================================================
input group "▸ MA 500"
input int    InpMAPeriod  = 500;           // MA Period
input color  InpMAColor   = clrWhite;      // Color
input int    InpMAWidth   = 2;             // Width

// ============================================================================
// BUFFERS
// ============================================================================
double MA500Buffer[];

// ============================================================================
// INITIALIZATION
// ============================================================================
int OnInit()
{
   SetIndexBuffer(0, MA500Buffer, INDICATOR_DATA);
   PlotIndexSetString(0, PLOT_LABEL, "MA" + IntegerToString(InpMAPeriod));
   PlotIndexSetInteger(0, PLOT_DRAW_BEGIN, InpMAPeriod);
   PlotIndexSetInteger(0, PLOT_LINE_COLOR, InpMAColor);
   PlotIndexSetInteger(0, PLOT_LINE_WIDTH, InpMAWidth);

   IndicatorSetString(INDICATOR_SHORTNAME, "ArpaBox MA" + IntegerToString(InpMAPeriod));
   IndicatorSetInteger(INDICATOR_DIGITS, _Digits);

   return(INIT_SUCCEEDED);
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
   if(rates_total < InpMAPeriod) return 0;

   int start = (prev_calculated > 0) ? prev_calculated - 1 : InpMAPeriod - 1;

   // First bar or full recalc: build initial sum
   if(prev_calculated <= InpMAPeriod)
   {
      double sum = 0;
      for(int j = 0; j < InpMAPeriod; j++)
         sum += close[j];
      MA500Buffer[InpMAPeriod - 1] = sum / (double)InpMAPeriod;
      start = InpMAPeriod;
   }

   // Incremental: running sum O(1) per bar
   for(int i = start; i < rates_total; i++)
   {
      MA500Buffer[i] = MA500Buffer[i - 1] + (close[i] - close[i - InpMAPeriod]) / (double)InpMAPeriod;
   }

   return(rates_total);
}
//+------------------------------------------------------------------+
