const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/strategy');
const { DEFAULT_SETTINGS } = require('../src/config');

const spec = { digits: 5, point: 0.00001, pip: 0.0001, tickSize: 0.00001, minVolume: 0.01, maxVolume: 100, volumeStep: 0.01, stopsLevel: 0 };
const bars = (hi, lo, n = 12) => Array.from({ length: n }, () => ({ high: hi, low: lo }));

test('buy stop above, sell stop below, $1 TP = 10 pips at 0.01 lot', () => {
  const p = S.computeBreakout({ candles: bars(1.1010, 1.1000), bid: 1.1005, ask: 1.10058, spec, valuePerPriceUnit: 100000, settings: DEFAULT_SETTINGS });
  assert.ok(p.ok, p.reason);
  assert.strictEqual(p.volume, 0.01);
  assert.strictEqual(p.buy.price, 1.1011);
  assert.strictEqual(p.buy.tp, 1.1021);
  assert.strictEqual(p.buy.sl, 1.1001);
  assert.strictEqual(p.sell.price, 1.0999);
  assert.strictEqual(p.sell.tp, 1.0989);
  assert.strictEqual(p.sell.sl, 1.1009);
});

test('rejects too quiet and too wild markets', () => {
  assert.ok(!S.computeBreakout({ candles: bars(1.1002, 1.1000), bid: 1.1001, ask: 1.1001, spec, valuePerPriceUnit: 1e5, settings: DEFAULT_SETTINGS }).ok);
  assert.ok(!S.computeBreakout({ candles: bars(1.1050, 1.1000), bid: 1.1020, ask: 1.1020, spec, valuePerPriceUnit: 1e5, settings: DEFAULT_SETTINGS }).ok);
});

test('rejects when price already broke out', () => {
  const p = S.computeBreakout({ candles: bars(1.1010, 1.1000), bid: 1.1012, ask: 1.1013, spec, valuePerPriceUnit: 1e5, settings: DEFAULT_SETTINGS });
  assert.ok(!p.ok);
});

test('session hours and weekends', () => {
  assert.ok(S.sessionOpen(new Date('2026-12-07T10:00:00Z'), DEFAULT_SETTINGS)); // Monday
  assert.ok(!S.sessionOpen(new Date('2026-12-07T05:00:00Z'), DEFAULT_SETTINGS));
  assert.ok(!S.sessionOpen(new Date('2026-12-11T16:00:00Z'), DEFAULT_SETTINGS)); // Friday after 15
  assert.ok(!S.sessionOpen(new Date('2026-12-12T10:00:00Z'), DEFAULT_SETTINGS)); // Saturday
});

test('day stats only counts this bot', () => {
  const r = S.dayStats([
    { magic: 20261207, entry: 'in', profit: 0, symbol: 'EURUSD', time: '2026-12-07T10:00:00Z' },
    { magic: 20261207, entry: 'out', profit: 1.02, symbol: 'EURUSD', time: '2026-12-07T10:05:00Z' },
    { magic: 1, entry: 'out', profit: -50, symbol: 'EURUSD', time: '2026-12-07T10:05:00Z' },
  ], 20261207);
  assert.strictEqual(r.trades, 1);
  assert.strictEqual(Number(r.closedPL.toFixed(2)), 1.02);
  assert.ok(r.lastClose.EURUSD);
});
