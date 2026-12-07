//+------------------------------------------------------------------+
//|                                                    IponBot.mq5   |
//|  Breakout scalper para sa EURUSD / GBPUSD (MetaTrader 5, Exness)  |
//|                                                                  |
//|  Paano gumagana:                                                 |
//|   1. Tinitingnan ang high/low ng huling ilang candles (range).   |
//|   2. Naglalagay ng BUY STOP sa ibabaw at SELL STOP sa ilalim.    |
//|   3. Pag na-trigger ang isa, binubura ang kabila (OCO).          |
//|   4. Sinasara agad pag umabot sa +$ target (hal. +$1).           |
//|   5. May STOP LOSS bawat trade. Walang martingale, walang grid.  |
//|   6. Titigil para sa araw pag naabot ang daily target o max loss.|
//|   7. Hindi nagte-trade malapit sa malalaking balita (live lang). |
//+------------------------------------------------------------------+
#property copyright "Francis Ivan Suela"
#property version   "1.00"
#property description "IponBot - maliit pero tuloy-tuloy na ipon. Laging i-test sa DEMO muna."

#include <Trade/Trade.mqh>

//--- Mga setting (puwedeng baguhin sa MT5 bago i-attach ang bot)
input group "Laki ng trade"
input double LotSize              = 0.01;   // Lot size (0.01 = pinakamaliit)
input double TakeProfitUSD        = 1.00;   // Isara pag kita ay umabot sa ganitong $
input double StopLossPips         = 10.0;   // Stop loss (pips) - PROTEKSYON, huwag tanggalin

input group "Entry (buy stop / sell stop)"
input ENUM_TIMEFRAMES RangeTimeframe = PERIOD_M5; // Timeframe ng range
input int    RangeBars            = 12;     // Ilang candles ang titingnan (12 x M5 = 1 oras)
input double BufferPips           = 1.0;    // Layo ng order sa high/low (pips)
input double MinRangePips         = 4.0;    // Masyadong tahimik ang market kung mas maliit dito
input double MaxRangePips         = 20.0;   // Masyadong magulo ang market kung mas malaki dito
input int    PendingExpiryMinutes = 30;     // Burahin ang pending orders pag hindi na-trigger
input int    CooldownMinutes      = 10;     // Pahinga pagkatapos ng bawat trade
input double MaxSpreadPips        = 1.5;    // Huwag mag-trade pag malaki ang spread

input group "Oras (Exness server time = GMT)"
input int    StartHour            = 7;      // Simula (7 GMT = 3PM sa Pilipinas)
input int    EndHour              = 17;     // Tapos  (17 GMT = 1AM sa Pilipinas)
input bool   CloseAtEndHour       = true;   // Isara ang open trade pag tapos na ang oras
input int    FridayStopHour       = 15;     // Biyernes: titigil nang maaga bago mag-weekend

input group "Proteksyon sa araw-araw (para sa buong account)"
input double DailyProfitTargetUSD = 2.00;   // Tama na para sa araw pag kumita ng ganito
input double DailyMaxLossUSD      = 2.00;   // Tigil para sa araw pag natalo ng ganito
input int    MaxTradesPerDay      = 6;      // Pinakamaraming trades kada araw

input group "Balita (news filter)"
input bool   UseNewsFilter        = true;   // Iwasan ang high-impact news (live/demo lang)
input int    NewsMinutesBefore    = 30;     // Ilang minuto bago ang balita titigil
input int    NewsMinutesAfter     = 30;     // Ilang minuto pagkatapos ng balita titigil

input group "Iba pa"
input ulong  MagicNumber          = 20261207; // ID ng bot (parehas dapat sa EURUSD at GBPUSD)
input bool   SendPhoneNotifications = true;   // Mag-notify sa MT5 app sa cellphone

//--- Globals
CTrade trade;
double gPip = 0.0;
string gStopKey;

//+------------------------------------------------------------------+
int OnInit()
  {
   int digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   gPip = (digits == 3 || digits == 5) ? _Point * 10.0 : _Point;

   trade.SetExpertMagicNumber(MagicNumber);
   trade.SetDeviationInPoints(10);
   trade.SetTypeFillingBySymbol(_Symbol);

   gStopKey = "IponBot_" + (string)MagicNumber + "_stopday";

   if(StopLossPips <= 0)
     {
      Alert("IponBot: Kailangan may Stop Loss. Ilagay ang StopLossPips na higit sa 0.");
      return INIT_PARAMETERS_INCORRECT;
     }
   if(TakeProfitUSD <= 0 || DailyMaxLossUSD <= 0)
     {
      Alert("IponBot: TakeProfitUSD at DailyMaxLossUSD ay dapat higit sa 0.");
      return INIT_PARAMETERS_INCORRECT;
     }
   if(StartHour >= EndHour)
     {
      Alert("IponBot: Dapat mas maaga ang StartHour kaysa EndHour.");
      return INIT_PARAMETERS_INCORRECT;
     }

   Print("IponBot sinimulan sa ", _Symbol, ". Lot=", DoubleToString(NormLot(LotSize), 2),
         " TP=$", DoubleToString(TakeProfitUSD, 2), " SL=", DoubleToString(StopLossPips, 1), " pips");
   return INIT_SUCCEEDED;
  }

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   Comment("");
  }

//+------------------------------------------------------------------+
void OnTick()
  {
   double closedPL = 0.0;
   int    tradesToday = 0;
   datetime lastClose = 0;
   TodayStats(closedPL, tradesToday, lastClose);
   double floatingPL = FloatingPL();
   double dayPL = closedPL + floatingPL;
   datetime today = DayStart();

   //--- 1. Daily stop (shared between EURUSD and GBPUSD charts)
   bool stoppedToday = GlobalVariableCheck(gStopKey) && (datetime)GlobalVariableGet(gStopKey) == today;
   if(!stoppedToday && (dayPL >= DailyProfitTargetUSD || dayPL <= -DailyMaxLossUSD))
     {
      GlobalVariableSet(gStopKey, (double)today);
      stoppedToday = true;
      Notify(StringFormat("IponBot: %s para ngayong araw. Resulta: %s$%.2f",
                          dayPL >= 0 ? "TAPOS NA (target naabot)" : "TUMIGIL (max loss)",
                          dayPL >= 0 ? "+" : "-", MathAbs(dayPL)));
     }
   if(stoppedToday)
     {
      CloseEverything();
      ShowStatus(dayPL, closedPL, floatingPL, tradesToday, "Tapos na para ngayong araw. Balik bukas.");
      return;
     }

   //--- 2. Manage open trade on this symbol
   ManageOpenPosition();
   ExpireOldPendings();

   //--- 3. Trading hours
   if(!SessionOpen())
     {
      DeleteSymbolPendings();
      if(CloseAtEndHour)
         CloseSymbolPositions();
      ShowStatus(dayPL, closedPL, floatingPL, tradesToday, "Sarado ang oras ng trading. Naghihintay.");
      return;
     }

   if(HasSymbolPosition())
     {
      ShowStatus(dayPL, closedPL, floatingPL, tradesToday, "May open trade. Binabantayan.");
      return;
     }
   if(HasSymbolPending())
     {
      ShowStatus(dayPL, closedPL, floatingPL, tradesToday, "Naka-abang ang buy stop / sell stop.");
      return;
     }

   //--- 4. Filters before placing new orders
   if(tradesToday >= MaxTradesPerDay)
     {
      ShowStatus(dayPL, closedPL, floatingPL, tradesToday, "Naabot ang max trades ngayong araw.");
      return;
     }
   if(lastClose > 0 && TimeCurrent() - lastClose < CooldownMinutes * 60)
     {
      ShowStatus(dayPL, closedPL, floatingPL, tradesToday, "Nagpapahinga (cooldown).");
      return;
     }
   double spreadPips = (SymbolInfoDouble(_Symbol, SYMBOL_ASK) - SymbolInfoDouble(_Symbol, SYMBOL_BID)) / gPip;
   if(spreadPips > MaxSpreadPips)
     {
      ShowStatus(dayPL, closedPL, floatingPL, tradesToday,
                 StringFormat("Malaki ang spread (%.1f pips). Naghihintay.", spreadPips));
      return;
     }
   if(NewsSoon())
     {
      ShowStatus(dayPL, closedPL, floatingPL, tradesToday, "May malaking balita. Iwas muna.");
      return;
     }

   //--- 5. Place the breakout orders
   string result = PlaceBreakoutOrders();
   ShowStatus(dayPL, closedPL, floatingPL, tradesToday, result);
  }

//+------------------------------------------------------------------+
//| Notifications sa cellphone kapag pumasok o nagsara ang trade     |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
  {
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD)
      return;
   if(!HistoryDealSelect(trans.deal))
      return;
   if((ulong)HistoryDealGetInteger(trans.deal, DEAL_MAGIC) != MagicNumber)
      return;
   if(HistoryDealGetString(trans.deal, DEAL_SYMBOL) != _Symbol)
      return;

   long   entry  = HistoryDealGetInteger(trans.deal, DEAL_ENTRY);
   long   type   = HistoryDealGetInteger(trans.deal, DEAL_TYPE);
   double price  = HistoryDealGetDouble(trans.deal, DEAL_PRICE);
   double volume = HistoryDealGetDouble(trans.deal, DEAL_VOLUME);

   if(entry == DEAL_ENTRY_IN)
     {
      Notify(StringFormat("IponBot: PUMASOK %s %s %.2f lot @ %s",
                          type == DEAL_TYPE_BUY ? "BUY" : "SELL", _Symbol, volume,
                          DoubleToString(price, _Digits)));
     }
   else if(entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY)
     {
      double pl = HistoryDealGetDouble(trans.deal, DEAL_PROFIT)
                  + HistoryDealGetDouble(trans.deal, DEAL_SWAP)
                  + HistoryDealGetDouble(trans.deal, DEAL_COMMISSION);
      Notify(StringFormat("IponBot: SARADO %s  %s$%.2f", _Symbol, pl >= 0 ? "+" : "-", MathAbs(pl)));
     }
  }

//+------------------------------------------------------------------+
//| Helpers                                                          |
//+------------------------------------------------------------------+
datetime DayStart()
  {
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   dt.hour = 0;
   dt.min  = 0;
   dt.sec  = 0;
   return StructToTime(dt);
  }

//--- Closed profit today (all symbols of this bot), trades opened today, last close on this symbol
void TodayStats(double &closedPL, int &trades, datetime &lastCloseThisSymbol)
  {
   closedPL = 0.0;
   trades = 0;
   lastCloseThisSymbol = 0;
   if(!HistorySelect(DayStart(), TimeCurrent() + 60))
      return;
   int total = HistoryDealsTotal();
   for(int i = 0; i < total; i++)
     {
      ulong t = HistoryDealGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)HistoryDealGetInteger(t, DEAL_MAGIC) != MagicNumber)
         continue;
      long entry = HistoryDealGetInteger(t, DEAL_ENTRY);
      if(entry == DEAL_ENTRY_IN)
         trades++;
      closedPL += HistoryDealGetDouble(t, DEAL_PROFIT)
                  + HistoryDealGetDouble(t, DEAL_SWAP)
                  + HistoryDealGetDouble(t, DEAL_COMMISSION);
      if((entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY) &&
         HistoryDealGetString(t, DEAL_SYMBOL) == _Symbol)
        {
         datetime dt = (datetime)HistoryDealGetInteger(t, DEAL_TIME);
         if(dt > lastCloseThisSymbol)
            lastCloseThisSymbol = dt;
        }
     }
  }

//--- Floating profit of all open trades of this bot (all symbols)
double FloatingPL()
  {
   double pl = 0.0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) != MagicNumber)
         continue;
      pl += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
     }
   return pl;
  }

bool HasSymbolPosition()
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) == MagicNumber &&
         PositionGetString(POSITION_SYMBOL) == _Symbol)
         return true;
     }
   return false;
  }

bool HasSymbolPending()
  {
   for(int i = OrdersTotal() - 1; i >= 0; i--)
     {
      ulong t = OrderGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)OrderGetInteger(ORDER_MAGIC) == MagicNumber &&
         OrderGetString(ORDER_SYMBOL) == _Symbol)
         return true;
     }
   return false;
  }

//--- Close at +$ target, and cancel the opposite pending order (OCO)
void ManageOpenPosition()
  {
   bool hasPosition = false;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) != MagicNumber ||
         PositionGetString(POSITION_SYMBOL) != _Symbol)
         continue;
      hasPosition = true;
      double pl = PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
      if(pl >= TakeProfitUSD)
         trade.PositionClose(t);
     }
   if(hasPosition)
      DeleteSymbolPendings();
  }

void ExpireOldPendings()
  {
   for(int i = OrdersTotal() - 1; i >= 0; i--)
     {
      ulong t = OrderGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)OrderGetInteger(ORDER_MAGIC) != MagicNumber ||
         OrderGetString(ORDER_SYMBOL) != _Symbol)
         continue;
      datetime setup = (datetime)OrderGetInteger(ORDER_TIME_SETUP);
      if(TimeCurrent() - setup > PendingExpiryMinutes * 60)
         trade.OrderDelete(t);
     }
  }

void DeleteSymbolPendings()
  {
   for(int i = OrdersTotal() - 1; i >= 0; i--)
     {
      ulong t = OrderGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)OrderGetInteger(ORDER_MAGIC) == MagicNumber &&
         OrderGetString(ORDER_SYMBOL) == _Symbol)
         trade.OrderDelete(t);
     }
  }

void CloseSymbolPositions()
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) == MagicNumber &&
         PositionGetString(POSITION_SYMBOL) == _Symbol)
         trade.PositionClose(t);
     }
  }

//--- Close all trades and delete all pending orders of this bot (all symbols)
void CloseEverything()
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) == MagicNumber)
         trade.PositionClose(t);
     }
   for(int i = OrdersTotal() - 1; i >= 0; i--)
     {
      ulong t = OrderGetTicket(i);
      if(t == 0)
         continue;
      if((ulong)OrderGetInteger(ORDER_MAGIC) == MagicNumber)
         trade.OrderDelete(t);
     }
  }

bool SessionOpen()
  {
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   if(dt.day_of_week == 0 || dt.day_of_week == 6)
      return false;
   if(dt.day_of_week == 5 && dt.hour >= FridayStopHour)
      return false;
   return (dt.hour >= StartHour && dt.hour < EndHour);
  }

//--- High-impact news filter (uses MT5's built-in economic calendar; off in Strategy Tester)
bool NewsSoon()
  {
   if(!UseNewsFilter || MQLInfoInteger(MQL_TESTER))
      return false;

   static datetime lastCheck = 0;
   static bool     lastResult = false;
   if(TimeCurrent() - lastCheck < 60)
      return lastResult;
   lastCheck = TimeCurrent();

   string base  = SymbolInfoString(_Symbol, SYMBOL_CURRENCY_BASE);
   string quote = SymbolInfoString(_Symbol, SYMBOL_CURRENCY_PROFIT);
   lastResult = HighImpactNews(base) || HighImpactNews(quote);
   return lastResult;
  }

bool HighImpactNews(const string currency)
  {
   MqlCalendarValue values[];
   datetime now  = TimeTradeServer();
   datetime from = now - NewsMinutesAfter * 60;
   datetime to   = now + NewsMinutesBefore * 60;
   if(CalendarValueHistory(values, from, to, NULL, currency) <= 0)
      return false;
   for(int i = 0; i < ArraySize(values); i++)
     {
      MqlCalendarEvent ev;
      if(CalendarEventById(values[i].event_id, ev) && ev.importance == CALENDAR_IMPORTANCE_HIGH)
         return true;
     }
   return false;
  }

double NormLot(double lots)
  {
   double step = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double minL = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxL = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   if(step > 0)
      lots = MathFloor(lots / step + 1e-9) * step;
   lots = MathMax(minL, MathMin(maxL, lots));
   return NormalizeDouble(lots, 2);
  }

double NormPrice(double price)
  {
   double tick = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tick > 0)
      price = MathRound(price / tick) * tick;
   return NormalizeDouble(price, _Digits);
  }

//--- Place BUY STOP above the range and SELL STOP below it
string PlaceBreakoutOrders()
  {
   double highs[], lows[];
   if(CopyHigh(_Symbol, RangeTimeframe, 1, RangeBars, highs) != RangeBars ||
      CopyLow(_Symbol, RangeTimeframe, 1, RangeBars, lows) != RangeBars)
      return "Kulang pa ang chart data. Naghihintay.";

   double hi = highs[ArrayMaximum(highs)];
   double lo = lows[ArrayMinimum(lows)];
   double rangePips = (hi - lo) / gPip;
   if(rangePips < MinRangePips)
      return StringFormat("Masyadong tahimik ang market (range %.1f pips).", rangePips);
   if(rangePips > MaxRangePips)
      return StringFormat("Masyadong magulo ang market (range %.1f pips).", rangePips);

   double lots = NormLot(LotSize);
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tickValue <= 0 || tickSize <= 0)
      return "Walang tick value. Naghihintay.";

   // Price distance that equals TakeProfitUSD for this lot size
   double tpDist = TakeProfitUSD / (lots * tickValue / tickSize);
   double slDist = StopLossPips * gPip;

   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double minDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;

   double buyPrice  = NormPrice(hi + BufferPips * gPip);
   double sellPrice = NormPrice(lo - BufferPips * gPip);
   if(buyPrice <= ask + minDist || sellPrice >= bid - minDist)
      return "Nasa labas na ng range ang presyo. Hihintay ng bagong range.";

   double buySL  = NormPrice(buyPrice - slDist);
   double buyTP  = NormPrice(buyPrice + tpDist);
   double sellSL = NormPrice(sellPrice + slDist);
   double sellTP = NormPrice(sellPrice - tpDist);

   if(!trade.BuyStop(lots, buyPrice, _Symbol, buySL, buyTP, ORDER_TIME_GTC, 0, "IponBot"))
     {
      Print("IponBot: BuyStop failed: ", trade.ResultRetcodeDescription());
      return "Hindi nailagay ang buy stop. Susubukan ulit.";
     }
   if(!trade.SellStop(lots, sellPrice, _Symbol, sellSL, sellTP, ORDER_TIME_GTC, 0, "IponBot"))
     {
      Print("IponBot: SellStop failed: ", trade.ResultRetcodeDescription());
      DeleteSymbolPendings();
      return "Hindi nailagay ang sell stop. Susubukan ulit.";
     }
   return StringFormat("Bagong orders: BUY STOP %s / SELL STOP %s (range %.1f pips)",
                       DoubleToString(buyPrice, _Digits), DoubleToString(sellPrice, _Digits), rangePips);
  }

void Notify(const string msg)
  {
   Print(msg);
   if(SendPhoneNotifications && !MQLInfoInteger(MQL_TESTER))
      SendNotification(msg);
  }

void ShowStatus(double dayPL, double closedPL, double floatingPL, int trades, const string status)
  {
   Comment(StringFormat("IponBot v1.00  |  %s\n"
                        "Kita ngayong araw: %s$%.2f   (sarado %s$%.2f, bukas %s$%.2f)\n"
                        "Target: +$%.2f   Max loss: -$%.2f   Trades: %d/%d\n"
                        "Status: %s",
                        _Symbol,
                        dayPL >= 0 ? "+" : "-", MathAbs(dayPL),
                        closedPL >= 0 ? "+" : "-", MathAbs(closedPL),
                        floatingPL >= 0 ? "+" : "-", MathAbs(floatingPL),
                        DailyProfitTargetUSD, DailyMaxLossUSD, trades, MaxTradesPerDay,
                        status));
  }
//+------------------------------------------------------------------+
