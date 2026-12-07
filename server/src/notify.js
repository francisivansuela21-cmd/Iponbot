'use strict';
// Event log (makikita sa app) + optional Telegram notifications.
const { config } = require('./config');
const store = require('./store');

const MAX_EVENTS = 300;

function event(kind, message, data) {
  const s = store.get();
  const ev = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), time: new Date().toISOString(), kind, message, ...(data ? { data } : {}) };
  s.events.unshift(ev);
  if (s.events.length > MAX_EVENTS) s.events.length = MAX_EVENTS;
  store.save();
  console.log(`[${ev.time}] ${kind}: ${message}`);
  if (['open', 'close', 'daily', 'error', 'broker'].includes(kind)) telegram(message);
  return ev;
}

async function telegram(text) {
  if (!config.telegramToken || !config.telegramChatId) return;
  try {
    await fetch(`https://api.telegram.org/bot${config.telegramToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: config.telegramChatId, text: 'IponBot: ' + text }),
    });
  } catch (e) {
    console.error('Telegram error:', e.message);
  }
}

module.exports = { event };
