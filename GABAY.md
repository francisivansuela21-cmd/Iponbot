# IponBot: Gabay sa Pag-setup (DEMO muna!)

## Ano ang kailangan
1. **Exness DEMO account (MT5)**, Standard account, $50 na demo balance para parehas sa plano mo.
2. **Computer (Windows)** para sa unang setup at backtest. Hindi kaya ng MT5 sa cellphone na magpatakbo ng bot.
   - Para tumakbo ng 24/7: **VPS** (Exness free VPS kung qualified ka, o mga $5–10/buwan na Windows VPS).
3. **MT5 app sa cellphone** para makita mo ang trades at matanggap ang notifications.

## Hakbang 1: I-install ang bot
1. Buksan ang MetaTrader 5 sa computer, at mag-login sa Exness demo account.
2. **File → Open Data Folder → MQL5 → Experts**. Kopyahin dito ang `IponBot.mq5`.
3. Buksan ang **MetaEditor** (F4), buksan ang `IponBot.mq5`, at pindutin ang **Compile** (F7).
   - Kung may error, i-screenshot at ipakita sa akin, aayusin natin.

## Hakbang 2: Backtest (subukan sa nakaraang data)
1. Sa MT5, buksan ang **View → Strategy Tester** (Ctrl+R).
2. Expert: `IponBot`, Symbol: `EURUSD`, Timeframe: `M5`.
3. Date: hal. huling 6–12 buwan. Modelling: **Every tick based on real ticks**.
4. Deposit: `50` USD. Pindutin ang **Start**.
5. Ulitin para sa `GBPUSD`.
6. I-screenshot ang **Backtest** results tab at **Graph** at ipakita sa akin. Dito natin malalaman kung kailangan baguhin ang settings.

## Hakbang 3: Demo trading (2–4 linggo)
1. Buksan ang chart ng **EURUSD** (M5) at **GBPUSD** (M5).
2. I-drag ang `IponBot` sa bawat chart. Parehas na settings, parehas na MagicNumber.
3. I-check ang **Allow Algo Trading**, at i-on ang **Algo Trading** button sa itaas (dapat green).
4. Sa kaliwang itaas ng chart, makikita mo ang status ng bot (kita ngayong araw, trades, status).

## Hakbang 4: Notifications sa cellphone
1. Sa MT5 app sa cellphone: **Settings → Messages**, kopyahin ang **MetaQuotes ID**.
2. Sa MT5 sa computer: **Tools → Options → Notifications**, i-check ang *Enable Push Notifications* at ilagay ang MetaQuotes ID.
3. Makakatanggap ka ng: "PUMASOK BUY EURUSD…", "SARADO EURUSD +$1.00", "TAPOS NA para ngayong araw…"

## Default settings (para sa $50)
| Setting | Value | Ibig sabihin |
|---|---|---|
| LotSize | 0.01 | Pinakamaliit. 1 pip ≈ $0.10 |
| TakeProfitUSD | $1.00 | Sasara pag +$1 (mga 10 pips) |
| StopLossPips | 10 | Pinakamalaking talo kada trade ≈ $1 |
| DailyProfitTargetUSD | $2.00 | Tama na para sa araw |
| DailyMaxLossUSD | $2.00 | Tigil para sa araw pag natalo ng $2 |
| MaxTradesPerDay | 6 | Hindi sobrang trade |
| Oras | 7–17 GMT | 3PM–1AM sa Pilipinas (London + New York) |

## Mga patakaran natin (huwag kalimutan)
- **Demo muna** ng 2–4 na linggo. Real money lang pag maganda ang resulta.
- **Huwag tanggalin ang stop loss.**
- **Huwag doblehin ang lot pag natalo.** Yan ang nakakapag-ubos ng account.
- **Pera lang na kaya mong mawala** ang ilalagay mo.
