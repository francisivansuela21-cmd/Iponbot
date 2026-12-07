'use strict';
// SIMULATION broker: pekeng presyo at pekeng pera para ma-test ang app at bot
// nang walang Exness account. HINDI ito totoong market data.
const store = require('../store');

const SPECS = {
  EURUSD: { start: 1.0850, digits: 5, spreadPips: 0.8 },
  GBPUSD: { start: 1.2700, digits: 5, spreadPips: 1.0 },
  USDJPY: { start: 150.00, digits: 3, spreadPips: 1.0 },
  AUDUSD: { start: 0.6600, digits: 5, spreadPips: 1.0 },
  USDCAD: { start: 1.3600, digits: 5, spreadPips: 1.2 },
  USDCHF: { start: 0.8800, digits: 5, spreadPips: 1.2 },
  NZDUSD: { start: 0.6100, digits: 5, spreadPips: 1.2 },
  EURGBP: { start: 0.8550, digits: 5, spreadPips: 1.2 },
  EURJPY: { start: 162.50, digits: 3, spreadPips: 1.5 },
  GBPJPY: { start: 190.50, digits: 3, spreadPips: 2.0 },
  XAUUSD: { start: 2650.0, digits: 2, spreadPips: 2.5 },
};
const BAR_MS = 5 * 60 * 1000;

class SimBroker {
  constructor() {
    this.mode = 'sim';
    this.connected = false;
    this.symbols = {};
    this.timer = null;
  }

  _spec(symbol) {
    const s = SPECS[symbol];
    if (!s) throw new Error('Unknown symbol ' + symbol);
    const point = Math.pow(10, -s.digits);
    const pip = s.digits === 3 || s.digits === 5 ? point * 10 : symbol === 'XAUUSD' ? 0.1 : point;
    // dollars per 1.0 price unit per 1 lot (approximate for non-USD-quoted pairs)
    const contract = symbol === 'XAUUSD' ? 100 : 100000;
    const quoteToUsd = symbol.endsWith('JPY') ? 1 / 150 : symbol.endsWith('CAD') ? 1 / 1.36 : symbol.endsWith('CHF') ? 1 / 0.88 : symbol.endsWith('GBP') ? 1.27 : 1;
    return { ...s, point, pip, tickSize: point, valuePerPriceUnit: contract * quoteToUsd };
  }

  _sym(symbol) {
    if (!this.symbols[symbol]) {
      const sp = this._spec(symbol);
      // build 60 past bars with a random walk so the strategy has history
      const now = Date.now();
      const bars = [];
      const saved = this._acct().lastBid && this._acct().lastBid[symbol];
      let price = saved || sp.start;
      const firstBar = Math.floor(now / BAR_MS) * BAR_MS - 60 * BAR_MS;
      for (let i = 0; i < 60; i++) {
        const open = price;
        let high = open, low = open;
        for (let k = 0; k < 30; k++) {
          price += this._step(sp) * Math.sqrt(10);
          high = Math.max(high, price);
          low = Math.min(low, price);
        }
        bars.push({ time: firstBar + i * BAR_MS, open, high, low, close: price });
      }
      if (saved) {
        // ilipat ang history para ang huling presyo ay ang naka-save na presyo (walang biglang talon)
        const shift = saved - price;
        for (const b of bars) { b.open += shift; b.high += shift; b.low += shift; b.close += shift; }
        price = saved;
      }
      this.symbols[symbol] = { sp, bid: price, bars };
    }
    return this.symbols[symbol];
  }

  _step(sp) {
    // ~0.15 pip standard deviation per second (~3 pips per M5 candle)
    const u = Math.random() || 1e-9, v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * 0.15 * sp.pip;
  }

  _acct() {
    const s = store.get();
    if (!s.sim) s.sim = { balance: 50, deals: [], positions: [], orders: [], nextId: 1 };
    return s.sim;
  }

  async connect() {
    this._acct();
    this.connected = true;
    if (!this.timer) this.timer = setInterval(() => this._tick(), 1000);
  }

  async disconnect() {
    clearInterval(this.timer);
    this.timer = null;
    this.connected = false;
  }

  _tick() {
    const now = Date.now();
    const a = this._acct();
    const used = new Set([...store.get().settings.symbols, ...a.positions.map((p) => p.symbol), ...a.orders.map((o) => o.symbol)]);
    for (const symbol of used) {
      if (!SPECS[symbol]) continue;
      const st = this._sym(symbol);
      st.bid += this._step(st.sp);
      const barTime = Math.floor(now / BAR_MS) * BAR_MS;
      let bar = st.bars[st.bars.length - 1];
      if (bar.time !== barTime) {
        bar = { time: barTime, open: st.bid, high: st.bid, low: st.bid, close: st.bid };
        st.bars.push(bar);
        if (st.bars.length > 300) st.bars.shift();
      }
      bar.high = Math.max(bar.high, st.bid);
      bar.low = Math.min(bar.low, st.bid);
      bar.close = st.bid;
    }
    a.lastBid = Object.fromEntries(Object.entries(this.symbols).map(([k, v]) => [k, v.bid]));
    this._matchOrders();
    this._checkStops();
    store.save();
  }

  _quote(symbol) {
    const st = this._sym(symbol);
    const spread = st.sp.spreadPips * st.sp.pip;
    return { bid: st.bid, ask: st.bid + spread, sp: st.sp };
  }

  _matchOrders() {
    const a = this._acct();
    for (const o of [...a.orders]) {
      const q = this._quote(o.symbol);
      const hit = o.type === 'buystop' ? q.ask >= o.openPrice : q.bid <= o.openPrice;
      if (!hit) continue;
      a.orders = a.orders.filter((x) => x.id !== o.id);
      const side = o.type === 'buystop' ? 'buy' : 'sell';
      const price = Number((side === 'buy' ? q.ask : q.bid).toFixed(q.sp.digits));
      const pos = { id: String(a.nextId++), symbol: o.symbol, type: side, volume: o.volume, openPrice: price, sl: o.sl, tp: o.tp, magic: o.magic, time: new Date().toISOString() };
      a.positions.push(pos);
      a.deals.push({ id: String(a.nextId++), symbol: o.symbol, entry: 'in', side, volume: o.volume, price, profit: 0, time: pos.time, magic: o.magic, positionId: pos.id });
    }
  }

  _posProfit(p) {
    const q = this._quote(p.symbol);
    const close = p.type === 'buy' ? q.bid : q.ask;
    const diff = p.type === 'buy' ? close - p.openPrice : p.openPrice - close;
    return { profit: diff * p.volume * q.sp.valuePerPriceUnit, close };
  }

  _checkStops() {
    const a = this._acct();
    for (const p of [...a.positions]) {
      const q = this._quote(p.symbol);
      const px = p.type === 'buy' ? q.bid : q.ask;
      const slHit = p.sl && (p.type === 'buy' ? px <= p.sl : px >= p.sl);
      const tpHit = p.tp && (p.type === 'buy' ? px >= p.tp : px <= p.tp);
      if (slHit || tpHit) this._close(p.id, slHit ? 'sl' : 'tp');
    }
  }

  _close(id, reason) {
    const a = this._acct();
    const p = a.positions.find((x) => x.id === id);
    if (!p) return null;
    const { profit, close: rawClose } = this._posProfit(p);
    const close = Number(rawClose.toFixed(this._sym(p.symbol).sp.digits));
    a.positions = a.positions.filter((x) => x.id !== id);
    a.balance += profit;
    const deal = { id: String(a.nextId++), symbol: p.symbol, entry: 'out', side: p.type === 'buy' ? 'sell' : 'buy', volume: p.volume, price: close, profit, time: new Date().toISOString(), magic: p.magic, positionId: p.id, reason };
    a.deals.push(deal);
    if (a.deals.length > 5000) a.deals.splice(0, a.deals.length - 5000);
    return deal;
  }

  // ---- common broker interface ----
  async getAccount() {
    const a = this._acct();
    const floating = a.positions.reduce((s, p) => s + this._posProfit(p).profit, 0);
    return { balance: a.balance, equity: a.balance + floating, currency: 'USD', login: 'SIMULATION', server: 'IponBot-Sim', broker: 'Simulation' };
  }

  async getSpec(symbol) {
    const sp = this._sym(symbol).sp;
    return { digits: sp.digits, point: sp.point, pip: sp.pip, tickSize: sp.tickSize, minVolume: 0.01, maxVolume: 100, volumeStep: 0.01, stopsLevel: 0 };
  }

  async getPrice(symbol) {
    const q = this._quote(symbol);
    return { bid: q.bid, ask: q.ask, valuePerPriceUnit: q.sp.valuePerPriceUnit, time: new Date() };
  }

  async getCandles(symbol, count) {
    const bars = this._sym(symbol).bars;
    return bars.slice(-(count + 1), -1).map((b) => ({ ...b, time: new Date(b.time) }));
  }

  async getPositions() {
    return this._acct().positions.map((p) => ({ ...p, profit: this._posProfit(p).profit, currentPrice: this._posProfit(p).close }));
  }

  async getOrders() {
    return this._acct().orders.map((o) => ({ ...o }));
  }

  async getDeals(from, to) {
    return this._acct().deals.filter((d) => {
      const t = new Date(d.time);
      return t >= from && t <= to;
    }).map((d) => ({ ...d, time: new Date(d.time) }));
  }

  async placeStop(symbol, side, volume, openPrice, sl, tp, magic) {
    const a = this._acct();
    const o = { id: String(a.nextId++), symbol, type: side === 'buy' ? 'buystop' : 'sellstop', volume, openPrice, sl, tp, magic, time: new Date().toISOString() };
    a.orders.push(o);
    store.save();
    return o.id;
  }

  async cancelOrder(id) {
    const a = this._acct();
    a.orders = a.orders.filter((o) => o.id !== id);
    store.save();
  }

  async closePosition(id) {
    this._close(id, 'bot');
    store.save();
  }

  async serverTime() {
    return new Date();
  }
}

module.exports = { SimBroker };
