'use strict';
// Pure helpers ng IponBot strategy (walang network), para madaling i-test.

function utcDayStart(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function dayKey(d) {
  return utcDayStart(d).toISOString().slice(0, 10);
}

function sessionOpen(now, s) {
  const dow = now.getUTCDay();
  const h = now.getUTCHours();
  if (dow === 0 || dow === 6) return false;
  if (dow === 5 && h >= s.fridayStopHourUTC) return false;
  return h >= s.startHourUTC && h < s.endHourUTC;
}

function normLot(lots, spec) {
  const step = spec.volumeStep || 0.01;
  let v = Math.floor(lots / step + 1e-9) * step;
  v = Math.max(spec.minVolume || 0.01, Math.min(spec.maxVolume || 100, v));
  return Number(v.toFixed(2));
}

function normPrice(p, spec) {
  const tick = spec.tickSize || spec.point;
  return Number((Math.round(p / tick) * tick).toFixed(spec.digits));
}

// Summary ng araw: closed P/L, ilang trades ang pumasok, at kailan huling nagsara bawat symbol
function dayStats(deals, magic) {
  let closedPL = 0;
  let trades = 0;
  const lastClose = {};
  for (const d of deals) {
    if (Number(d.magic) !== Number(magic)) continue;
    closedPL += d.profit || 0;
    if (d.entry === 'in') trades++;
    if (d.entry === 'out') {
      const t = new Date(d.time).getTime();
      if (!lastClose[d.symbol] || t > lastClose[d.symbol]) lastClose[d.symbol] = t;
    }
  }
  return { closedPL, trades, lastClose };
}

// Kalkulahin ang buy stop / sell stop mula sa range ng huling candles
function computeBreakout({ candles, bid, ask, spec, valuePerPriceUnit, settings: s }) {
  if (!candles || candles.length < s.rangeBars) return { ok: false, reason: 'Kulang pa ang chart data. Naghihintay.' };
  const bars = candles.slice(-s.rangeBars);
  const hi = Math.max(...bars.map((b) => b.high));
  const lo = Math.min(...bars.map((b) => b.low));
  const pip = spec.pip;
  const rangePips = (hi - lo) / pip;
  if (rangePips < s.minRangePips) return { ok: false, reason: `Masyadong tahimik ang market (range ${rangePips.toFixed(1)} pips).`, rangePips };
  if (rangePips > s.maxRangePips) return { ok: false, reason: `Masyadong magulo ang market (range ${rangePips.toFixed(1)} pips).`, rangePips };
  if (!(valuePerPriceUnit > 0)) return { ok: false, reason: 'Walang tick value. Naghihintay.' };

  const volume = normLot(s.lotSize, spec);
  const tpDist = s.takeProfitUSD / (volume * valuePerPriceUnit);
  const slDist = s.stopLossPips * pip;
  const minDist = spec.stopsLevel || 0;

  const buyPrice = normPrice(hi + s.bufferPips * pip, spec);
  const sellPrice = normPrice(lo - s.bufferPips * pip, spec);
  if (buyPrice <= ask + minDist || sellPrice >= bid - minDist) {
    return { ok: false, reason: 'Nasa labas na ng range ang presyo. Hihintay ng bagong range.', rangePips };
  }
  return {
    ok: true,
    rangePips,
    volume,
    buy: { price: buyPrice, sl: normPrice(buyPrice - slDist, spec), tp: normPrice(buyPrice + tpDist, spec) },
    sell: { price: sellPrice, sl: normPrice(sellPrice + slDist, spec), tp: normPrice(sellPrice - tpDist, spec) },
  };
}

module.exports = { utcDayStart, dayKey, sessionOpen, normLot, normPrice, dayStats, computeBreakout };
