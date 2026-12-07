'use strict';
// High-impact news filter gamit ang libreng weekly economic calendar.
const { config } = require('./config');

let cache = { at: 0, events: [], ok: false };

async function refresh() {
  if (Date.now() - cache.at < 60 * 60 * 1000 && cache.ok) return cache;
  if (Date.now() - cache.at < 5 * 60 * 1000 && !cache.ok && cache.at) return cache; // retry every 5 minutes
  try {
    const res = await fetch(config.newsUrl, { headers: { 'User-Agent': 'IponBot/1.0' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const list = await res.json();
    cache = {
      at: Date.now(),
      ok: true,
      events: list
        .filter((e) => String(e.impact).toLowerCase() === 'high')
        .map((e) => ({ title: e.title, currency: e.country, time: new Date(e.date) }))
        .filter((e) => !isNaN(e.time)),
    };
  } catch (e) {
    console.error('News calendar error:', e.message);
    cache = { ...cache, at: Date.now(), ok: false };
  }
  return cache;
}

function currenciesOf(symbol) {
  return [symbol.slice(0, 3), symbol.slice(3, 6)];
}

// Ibinabalik ang balita na dahilan para huminto, o null
async function blockingNews(symbol, settings, now = new Date()) {
  const { events } = await refresh();
  const curs = currenciesOf(symbol);
  return (
    events.find((e) => {
      if (!curs.includes(e.currency)) return false;
      const diffMin = (e.time - now) / 60000;
      return diffMin <= settings.newsMinutesBefore && diffMin >= -settings.newsMinutesAfter;
    }) || null
  );
}

async function upcoming(symbols, now = new Date()) {
  const { events, ok } = await refresh();
  const curs = new Set(symbols.flatMap(currenciesOf));
  return {
    ok,
    events: events.filter((e) => curs.has(e.currency) && e.time - now > -60 * 60000).sort((a, b) => a.time - b.time).slice(0, 15),
  };
}

module.exports = { blockingNews, upcoming, _setCacheForTest: (c) => (cache = c) };
