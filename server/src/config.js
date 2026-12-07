'use strict';
const path = require('path');

const config = {
  port: Number(process.env.PORT || 8080),
  // 127.0.0.1 = maaabot lang sa loob ng VPS (dadaan sa HTTPS proxy). 0.0.0.0 = bukas sa lahat.
  host: process.env.HOST || '0.0.0.0',
  // Password na gagamitin sa app para mag-login. PALITAN ito.
  appPassword: process.env.APP_PASSWORD || '',
  // Token galing sa metaapi.cloud (kailangan lang para sa totoong Exness account)
  metaapiToken: process.env.METAAPI_TOKEN || '',
  dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data'),
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || '',
  telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
  newsUrl: process.env.NEWS_URL || 'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
};

const DEFAULT_SETTINGS = {
  symbols: ['EURUSD', 'GBPUSD'],
  lotSize: 0.01,
  takeProfitUSD: 1.0,
  stopLossPips: 10,
  rangeBars: 12, // M5 candles (12 = 1 oras)
  bufferPips: 1,
  minRangePips: 4,
  maxRangePips: 20,
  pendingExpiryMinutes: 30,
  cooldownMinutes: 10,
  maxSpreadPips: 1.5,
  startHourUTC: 7, // 3PM PH
  endHourUTC: 17, // 1AM PH
  closeAtEndHour: true,
  fridayStopHourUTC: 15,
  dailyProfitTargetUSD: 2.0,
  dailyMaxLossUSD: 2.0,
  maxTradesPerDay: 6,
  useNewsFilter: true,
  newsMinutesBefore: 30,
  newsMinutesAfter: 30,
  magic: 20261207,
};

// [min, max] para sa bawat number setting
const SETTING_LIMITS = {
  lotSize: [0.01, 1],
  takeProfitUSD: [0.1, 1000],
  stopLossPips: [1, 200],
  rangeBars: [3, 100],
  bufferPips: [0, 20],
  minRangePips: [0, 100],
  maxRangePips: [1, 500],
  pendingExpiryMinutes: [5, 600],
  cooldownMinutes: [0, 600],
  maxSpreadPips: [0.1, 20],
  startHourUTC: [0, 23],
  endHourUTC: [1, 24],
  fridayStopHourUTC: [0, 24],
  dailyProfitTargetUSD: [0.1, 100000],
  dailyMaxLossUSD: [0.1, 100000],
  maxTradesPerDay: [1, 200],
  newsMinutesBefore: [0, 240],
  newsMinutesAfter: [0, 240],
};

const ALLOWED_SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD', 'EURGBP', 'EURJPY', 'GBPJPY', 'XAUUSD'];

module.exports = { config, DEFAULT_SETTINGS, SETTING_LIMITS, ALLOWED_SYMBOLS };
