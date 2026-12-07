'use strict';
// Ang "utak" ng IponBot: tumatakbo nang tuloy-tuloy sa server.
const store = require('./store');
const { event } = require('./notify');
const news = require('./news');
const { SimBroker } = require('./brokers/sim');
const { MetaApiBroker } = require('./brokers/metaapi');
const S = require('./strategy');

const money = (v) => `${v >= 0 ? '+' : '-'}$${Math.abs(v).toFixed(2)}`;

class Bot {
  constructor() {
    this.broker = null;
    this.brokerState = 'none'; // none | connecting | connected | error
    this.brokerError = null;
    this.symbolStatus = {};
    this.today = { pl: 0, closedPL: 0, floatingPL: 0, trades: 0 };
    this.positions = [];
    this.orders = [];
    this.account = null;
    this.seenDeals = null;
    this.timer = null;
    this.busy = false;
    this.lastErrorAt = 0;
    this.lastCycleAt = null;
  }

  // ---------- broker ----------
  async restore() {
    const b = store.get().broker;
    if (b.mode === 'sim') return this._connect(new SimBroker());
    if (b.mode === 'metaapi' && b.accountId) {
      try {
        return this._connect(new MetaApiBroker(b.accountId));
      } catch (e) {
        this.brokerState = 'error';
        this.brokerError = e.message;
      }
    }
  }

  async connectSim() {
    await this.disconnect();
    const s = store.get();
    s.broker = { mode: 'sim', accountId: null, login: 'SIMULATION', server: 'IponBot-Sim' };
    store.save();
    event('broker', 'Naka-connect sa SIMULATION account ($50 na pekeng pera).');
    return this._connect(new SimBroker());
  }

  async connectExness({ login, password, server }) {
    await this.disconnect();
    const s = store.get();
    this.brokerState = 'connecting';
    this.brokerError = null;
    const accountId = await MetaApiBroker.createAccount({ login, password, server, magic: s.settings.magic });
    s.broker = { mode: 'metaapi', accountId, login: String(login), server };
    store.save();
    event('broker', `Kinokonekta ang Exness account ${login} (${server})...`);
    this._connect(new MetaApiBroker(accountId)); // runs in background (can take 1-3 minutes)
  }

  async _connect(broker) {
    this.brokerState = 'connecting';
    this.brokerError = null;
    try {
      await broker.connect();
      this.broker = broker;
      this.brokerState = 'connected';
      this.seenDeals = null;
      if (broker.mode === 'metaapi') event('broker', 'Connected na sa Exness account!');
      this._schedule(500);
    } catch (e) {
      this.brokerState = 'error';
      this.brokerError = e.message;
      event('error', 'Hindi maka-connect sa broker: ' + e.message);
    }
  }

  async disconnect({ forget = false } = {}) {
    clearTimeout(this.timer);
    this.timer = null;
    const b = this.broker;
    this.broker = null;
    this.brokerState = 'none';
    this.symbolStatus = {};
    this.positions = [];
    this.orders = [];
    this.account = null;
    if (b) {
      try {
        if (forget && b.remove) await b.remove();
        else await b.disconnect();
      } catch (e) { /* ignore */ }
    }
    if (forget) {
      const s = store.get();
      s.broker = { mode: null, accountId: null, login: null, server: null };
      s.running = false;
      store.save();
    }
  }

  // ---------- start / stop ----------
  start() {
    if (!this.broker) throw new Error('I-connect muna ang broker account.');
    store.get().running = true;
    store.save();
    event('bot', 'Bot ay NAKA-ON.');
    this._schedule(100);
  }

  async stop() {
    store.get().running = false;
    store.save();
    event('bot', 'Bot ay NAKA-OFF. Binura ang mga pending order.');
    if (this.broker) await this._cancelOrders((o) => true);
  }

  async closeAll() {
    if (!this.broker) return;
    await this._cancelOrders(() => true);
    const magic = store.get().settings.magic;
    for (const p of await this.broker.getPositions()) {
      if (Number(p.magic) === Number(magic)) await this.broker.closePosition(p.id);
    }
    event('bot', 'Isinara lahat ng trades ng bot.');
  }

  // ---------- loop ----------
  _schedule(ms) {
    clearTimeout(this.timer);
    const interval = this.broker && this.broker.mode === 'sim' ? 3000 : 5000;
    this.timer = setTimeout(() => this._loop(), ms ?? interval);
  }

  async _loop() {
    if (!this.broker) return;
    if (!this.busy) {
      this.busy = true;
      try {
        await this.cycle();
      } catch (e) {
        if (Date.now() - this.lastErrorAt > 5 * 60 * 1000) event('error', 'Error sa bot: ' + e.message);
        else console.error(e);
        this.lastErrorAt = Date.now();
      } finally {
        this.busy = false;
      }
    }
    this._schedule();
  }

  async _cancelOrders(pred) {
    const magic = store.get().settings.magic;
    const orders = await this.broker.getOrders();
    for (const o of orders) {
      if (Number(o.magic) === Number(magic) && pred(o)) await this.broker.cancelOrder(o.id);
    }
  }

  _setStatus(symbol, text, extra = {}) {
    this.symbolStatus[symbol] = { ...(this.symbolStatus[symbol] || {}), symbol, text, ...extra, at: new Date().toISOString() };
  }

  async cycle(now = new Date()) {
    const st = store.get();
    const s = st.settings;
    const broker = this.broker;
    const magic = Number(s.magic);
    const dayStart = S.utcDayStart(now);

    const [account, positions, orders, deals] = await Promise.all([
      broker.getAccount(),
      broker.getPositions(),
      broker.getOrders(),
      broker.getDeals(dayStart, new Date(now.getTime() + 60000)),
    ]);
    this.account = account;
    const myPos = positions.filter((p) => Number(p.magic) === magic);
    const myOrders = orders.filter((o) => Number(o.magic) === magic);
    this.positions = myPos;
    this.orders = myOrders;

    // notifications para sa bagong deals
    const myDeals = deals.filter((d) => Number(d.magic) === magic);
    if (!this.seenDeals) this.seenDeals = new Set(myDeals.map((d) => d.id));
    for (const d of myDeals) {
      if (this.seenDeals.has(d.id)) continue;
      this.seenDeals.add(d.id);
      if (d.entry === 'in') event('open', `PUMASOK ${d.side.toUpperCase()} ${d.symbol} ${d.volume} lot @ ${d.price}`, { symbol: d.symbol });
      else if (d.entry === 'out') event('close', `SARADO ${d.symbol} ${money(d.profit)}`, { symbol: d.symbol, profit: d.profit });
    }

    const { closedPL, trades, lastClose } = S.dayStats(myDeals, magic);
    const floatingPL = myPos.reduce((a, p) => a + (p.profit || 0), 0);
    const pl = closedPL + floatingPL;
    this.today = { pl, closedPL, floatingPL, trades };
    this.lastCycleAt = now.toISOString();

    if (!st.running) {
      for (const sym of s.symbols) this._setStatus(sym, 'Naka-OFF ang bot.');
      return;
    }

    // daily stop (para sa buong account)
    const today = S.dayKey(now);
    if (st.stopDay !== today && (pl >= s.dailyProfitTargetUSD || pl <= -s.dailyMaxLossUSD)) {
      st.stopDay = today;
      store.save();
      event('daily', pl >= 0 ? `TAPOS NA para ngayong araw! Kita: ${money(pl)} 🎉` : `TUMIGIL para ngayong araw (max loss). Resulta: ${money(pl)}. Balik bukas.`);
    }
    if (st.stopDay === today) {
      for (const p of myPos) await broker.closePosition(p.id);
      for (const o of myOrders) await broker.cancelOrder(o.id);
      for (const sym of s.symbols) this._setStatus(sym, 'Tapos na para ngayong araw. Balik bukas.');
      return;
    }

    // burahin ang orders ng mga symbol na tinanggal sa settings
    for (const o of myOrders) if (!s.symbols.includes(o.symbol)) await broker.cancelOrder(o.id);

    for (const symbol of s.symbols) {
      await this._runSymbol(symbol, {
        now, s, magic, trades, lastClose: lastClose[symbol],
        pos: myPos.filter((p) => p.symbol === symbol),
        ords: myOrders.filter((o) => o.symbol === symbol),
      });
    }
  }

  async _runSymbol(symbol, { now, s, magic, trades, lastClose, pos, ords }) {
    const broker = this.broker;
    const [spec, price] = await Promise.all([broker.getSpec(symbol), broker.getPrice(symbol)]);
    const spreadPips = (price.ask - price.bid) / spec.pip;
    const info = { bid: price.bid, ask: price.ask, spreadPips: Number(spreadPips.toFixed(1)), digits: spec.digits };

    // 1. bantayan ang open trade: isara pag umabot sa +$ target, at burahin ang kabilang order
    if (pos.length) {
      for (const p of pos) {
        if (p.profit >= s.takeProfitUSD) await broker.closePosition(p.id);
      }
      for (const o of ords) await broker.cancelOrder(o.id);
    }

    // 2. OCO: kung isang order na lang ang natira (na-trigger at nagsara na ang kabila), burahin ito
    let liveOrders = pos.length ? [] : ords;
    if (!pos.length && ords.length && !(ords.some((o) => o.type === 'buystop') && ords.some((o) => o.type === 'sellstop'))) {
      for (const o of ords) await broker.cancelOrder(o.id);
      liveOrders = [];
    }

    // 3. burahin ang lumang pending orders
    if (!pos.length) {
      for (const o of ords) {
        if (now - new Date(o.time) > s.pendingExpiryMinutes * 60000) {
          await broker.cancelOrder(o.id);
          liveOrders = liveOrders.filter((x) => x.id !== o.id);
        }
      }
    }

    // 4. oras ng trading
    if (!S.sessionOpen(now, s)) {
      for (const o of liveOrders) await broker.cancelOrder(o.id);
      if (s.closeAtEndHour) for (const p of pos) await broker.closePosition(p.id);
      return this._setStatus(symbol, 'Sarado ang oras ng trading. Naghihintay.', info);
    }
    if (pos.length) return this._setStatus(symbol, 'May open trade. Binabantayan.', info);
    if (liveOrders.length) return this._setStatus(symbol, 'Naka-abang ang buy stop / sell stop.', info);

    // 5. mga filter bago maglagay ng bagong orders
    if (trades >= s.maxTradesPerDay) return this._setStatus(symbol, 'Naabot ang max trades ngayong araw.', info);
    if (lastClose && now.getTime() - lastClose < s.cooldownMinutes * 60000) return this._setStatus(symbol, 'Nagpapahinga (cooldown).', info);
    if (spreadPips > s.maxSpreadPips) return this._setStatus(symbol, `Malaki ang spread (${spreadPips.toFixed(1)} pips). Naghihintay.`, info);
    if (s.useNewsFilter && broker.mode !== 'sim') {
      const n = await news.blockingNews(symbol, s, now);
      if (n) return this._setStatus(symbol, `May malaking balita (${n.currency}: ${n.title}). Iwas muna.`, info);
    }

    // 6. maglagay ng buy stop / sell stop
    const candles = await broker.getCandles(symbol, s.rangeBars);
    const plan = S.computeBreakout({ candles, bid: price.bid, ask: price.ask, spec, valuePerPriceUnit: price.valuePerPriceUnit, settings: s });
    if (!plan.ok) return this._setStatus(symbol, plan.reason, info);

    try {
      await broker.placeStop(symbol, 'buy', plan.volume, plan.buy.price, plan.buy.sl, plan.buy.tp, magic);
    } catch (e) {
      return this._setStatus(symbol, 'Hindi nailagay ang buy stop: ' + e.message, info);
    }
    try {
      await broker.placeStop(symbol, 'sell', plan.volume, plan.sell.price, plan.sell.sl, plan.sell.tp, magic);
    } catch (e) {
      await this._cancelOrders((o) => o.symbol === symbol);
      return this._setStatus(symbol, 'Hindi nailagay ang sell stop: ' + e.message, info);
    }
    event('orders', `${symbol}: BUY STOP ${plan.buy.price} / SELL STOP ${plan.sell.price} (range ${plan.rangePips.toFixed(1)} pips)`, { symbol });
    this._setStatus(symbol, `Naka-abang: BUY STOP ${plan.buy.price} / SELL STOP ${plan.sell.price}`, info);
  }

  // ---------- history ----------
  async history(days = 30) {
    if (!this.broker) return { trades: [], daily: [] };
    const magic = Number(store.get().settings.magic);
    const to = new Date(Date.now() + 60000);
    const from = new Date(S.utcDayStart(new Date()).getTime() - (days - 1) * 86400000);
    const deals = (await this.broker.getDeals(from, to)).filter((d) => Number(d.magic) === magic);
    const trades = deals.filter((d) => d.entry === 'out').sort((a, b) => new Date(b.time) - new Date(a.time))
      .map((d) => ({ id: d.id, symbol: d.symbol, side: d.side === 'buy' ? 'sell' : 'buy', volume: d.volume, price: d.price, profit: d.profit, time: new Date(d.time).toISOString() }));
    const byDay = {};
    for (const d of deals) {
      const k = S.dayKey(new Date(d.time));
      byDay[k] = byDay[k] || { day: k, pl: 0, trades: 0, wins: 0 };
      byDay[k].pl += d.profit || 0;
      if (d.entry === 'out') {
        byDay[k].trades++;
        if (d.profit > 0) byDay[k].wins++;
      }
    }
    const daily = Object.values(byDay).sort((a, b) => b.day.localeCompare(a.day));
    return { trades, daily };
  }

  snapshot() {
    const st = store.get();
    return {
      running: st.running,
      broker: { ...st.broker, accountId: undefined, state: this.brokerState, error: this.brokerError },
      account: this.account,
      today: this.today,
      stoppedToday: st.stopDay === S.dayKey(new Date()),
      sessionOpen: S.sessionOpen(new Date(), st.settings),
      symbols: st.settings.symbols.map((sym) => this.symbolStatus[sym] || { symbol: sym, text: '...' }),
      positions: this.positions,
      orders: this.orders,
      lastCycleAt: this.lastCycleAt,
      serverTime: new Date().toISOString(),
    };
  }
}

module.exports = { Bot };
