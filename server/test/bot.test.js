const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const fs = require('fs'); const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'iponbot-'));
const store = require('../src/store');
store.load();
const { Bot } = require('../src/bot');

const MAGIC = store.get().settings.magic;
const spec = { digits: 5, point: 0.00001, pip: 0.0001, tickSize: 0.00001, minVolume: 0.01, maxVolume: 100, volumeStep: 0.01, stopsLevel: 0 };
function fakeBroker({ positions = [], orders = [], deals = [] } = {}) {
  const calls = { closed: [], cancelled: [], placed: [] };
  return {
    mode: 'fake', calls,
    getAccount: async () => ({ balance: 50, equity: 50 }),
    getPositions: async () => positions, getOrders: async () => orders, getDeals: async () => deals,
    getSpec: async () => spec,
    getPrice: async () => ({ bid: 1.1005, ask: 1.10058, valuePerPriceUnit: 100000 }),
    getCandles: async () => Array.from({ length: 12 }, () => ({ high: 1.1010, low: 1.1000 })),
    closePosition: async (id) => calls.closed.push(id),
    cancelOrder: async (id) => calls.cancelled.push(id),
    placeStop: async (...a) => calls.placed.push(a),
  };
}
const MONDAY = new Date('2026-12-07T10:00:00Z');
function setup(b) { const bot = new Bot(); bot.broker = b; store.get().running = true; store.get().stopDay = null; return bot; }

test('closes trade at +$1 and cancels the opposite order', async () => {
  const b = fakeBroker({
    positions: [{ id: 'p1', symbol: 'EURUSD', type: 'buy', profit: 1.02, magic: MAGIC }],
    orders: [{ id: 'o2', symbol: 'EURUSD', type: 'sellstop', magic: MAGIC, time: MONDAY.toISOString() }],
  });
  await setup(b).cycle(MONDAY);
  assert.deepStrictEqual(b.calls.closed, ['p1']);
  assert.deepStrictEqual(b.calls.cancelled, ['o2']);
});

test('removes leftover single stop order after the other side filled and closed', async () => {
  const b = fakeBroker({ orders: [{ id: 'o2', symbol: 'EURUSD', type: 'sellstop', magic: MAGIC, time: MONDAY.toISOString() }] });
  await setup(b).cycle(MONDAY);
  assert.ok(b.calls.cancelled.includes('o2'));
});

test('places buy stop and sell stop when everything is ok', async () => {
  const b = fakeBroker();
  await setup(b).cycle(MONDAY);
  assert.strictEqual(b.calls.placed.length, 4); // EURUSD + GBPUSD
  assert.deepStrictEqual(b.calls.placed[0].slice(0, 6), ['EURUSD', 'buy', 0.01, 1.1011, 1.1001, 1.1021]);
});

test('stops for the day at the daily target and closes everything', async () => {
  const b = fakeBroker({
    positions: [{ id: 'p1', symbol: 'GBPUSD', type: 'buy', profit: 0.5, magic: MAGIC }],
    deals: [{ id: 'd1', entry: 'out', profit: 1.6, magic: MAGIC, symbol: 'EURUSD', time: MONDAY }],
  });
  const bot = setup(b);
  await bot.cycle(MONDAY);
  assert.strictEqual(store.get().stopDay, '2026-12-07');
  assert.deepStrictEqual(b.calls.closed, ['p1']);
  assert.strictEqual(b.calls.placed.length, 0);
});

test('does not trade outside hours or ignore other bots/manual trades', async () => {
  const b = fakeBroker({ positions: [{ id: 'manual', symbol: 'EURUSD', type: 'buy', profit: 5, magic: 0 }] });
  await setup(b).cycle(new Date('2026-12-07T03:00:00Z'));
  assert.strictEqual(b.calls.placed.length, 0);
  assert.deepStrictEqual(b.calls.closed, []);
});

test('respects max loss per day', async () => {
  const b = fakeBroker({ deals: [{ id: 'd1', entry: 'out', profit: -2.05, magic: MAGIC, symbol: 'EURUSD', time: MONDAY }] });
  await setup(b).cycle(MONDAY);
  assert.strictEqual(store.get().stopDay, '2026-12-07');
  assert.strictEqual(b.calls.placed.length, 0);
});
