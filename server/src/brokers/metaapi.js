'use strict';
// Totoong broker connection: Exness MT5 account sa pamamagitan ng MetaApi (metaapi.cloud).
const MetaApi = require('metaapi.cloud-sdk').default;
const { config } = require('../config');

const POS_TYPE = { POSITION_TYPE_BUY: 'buy', POSITION_TYPE_SELL: 'sell' };
const ORDER_TYPE = { ORDER_TYPE_BUY_STOP: 'buystop', ORDER_TYPE_SELL_STOP: 'sellstop', ORDER_TYPE_BUY_LIMIT: 'buylimit', ORDER_TYPE_SELL_LIMIT: 'selllimit' };
const ENTRY = { DEAL_ENTRY_IN: 'in', DEAL_ENTRY_OUT: 'out', DEAL_ENTRY_OUT_BY: 'out', DEAL_ENTRY_INOUT: 'inout' };

class MetaApiBroker {
  constructor(accountId) {
    if (!config.metaapiToken) throw new Error('Walang METAAPI_TOKEN sa server. Ilagay muna ito sa settings ng server.');
    this.mode = 'metaapi';
    this.api = new MetaApi(config.metaapiToken);
    this.accountId = accountId;
    this.account = null;
    this.conn = null;
    this.connected = false;
    this.specCache = {};
  }

  // Gumawa ng bagong MetaApi account mula sa Exness login. Hindi namin sine-save ang password.
  static async createAccount({ login, password, server, magic }) {
    if (!config.metaapiToken) throw new Error('Walang METAAPI_TOKEN sa server.');
    const api = new MetaApi(config.metaapiToken);
    const account = await api.metatraderAccountApi.createAccount({
      name: `IponBot ${login}`,
      type: 'cloud-g2',
      login: String(login),
      password,
      server,
      platform: 'mt5',
      magic,
    });
    return account.id;
  }

  async connect() {
    this.account = await this.api.metatraderAccountApi.getAccount(this.accountId);
    if (!['DEPLOYING', 'DEPLOYED'].includes(this.account.state)) await this.account.deploy();
    await this.account.waitConnected(300);
    this.conn = this.account.getRPCConnection();
    await this.conn.connect();
    await this.conn.waitSynchronized(300);
    this.connected = true;
  }

  async disconnect() {
    this.connected = false;
    try { if (this.conn) await this.conn.close(); } catch (e) { /* ignore */ }
    try { if (this.account) await this.account.undeploy(); } catch (e) { /* ignore */ }
  }

  async remove() {
    await this.disconnect();
    const account = this.account || (await this.api.metatraderAccountApi.getAccount(this.accountId));
    await account.remove();
  }

  async getAccount() {
    const i = await this.conn.getAccountInformation();
    return { balance: i.balance, equity: i.equity, currency: i.currency, login: String(i.login), server: i.server, broker: i.broker, name: i.name };
  }

  async getSpec(symbol) {
    if (!this.specCache[symbol]) {
      const s = await this.conn.getSymbolSpecification(symbol);
      const pip = s.pipSize || (s.digits === 3 || s.digits === 5 ? s.point * 10 : s.point);
      this.specCache[symbol] = {
        digits: s.digits, point: s.point, pip, tickSize: s.tickSize || s.point,
        minVolume: s.minVolume, maxVolume: s.maxVolume, volumeStep: s.volumeStep,
        stopsLevel: (s.stopsLevel || 0) * s.point,
      };
    }
    return this.specCache[symbol];
  }

  async getPrice(symbol) {
    const p = await this.conn.getSymbolPrice(symbol, true);
    const spec = await this.getSpec(symbol);
    return { bid: p.bid, ask: p.ask, valuePerPriceUnit: p.profitTickValue / spec.tickSize, time: new Date(p.time) };
  }

  // Huling `count` na tapos nang M5 candles, luma papunta sa bago
  async getCandles(symbol, count) {
    const raw = await this.account.getHistoricalCandles(symbol, '5m', undefined, count + 3);
    const now = Date.now();
    return raw
      .map((c) => ({ time: new Date(c.time), open: c.open, high: c.high, low: c.low, close: c.close }))
      .filter((c) => c.time.getTime() + 5 * 60 * 1000 <= now)
      .sort((a, b) => a.time - b.time)
      .slice(-count);
  }

  async getPositions() {
    const list = await this.conn.getPositions();
    return list.map((p) => ({
      id: String(p.id), symbol: p.symbol, type: POS_TYPE[p.type] || p.type, volume: p.volume,
      openPrice: p.openPrice, currentPrice: p.currentPrice, sl: p.stopLoss, tp: p.takeProfit, magic: p.magic,
      time: new Date(p.time).toISOString(), profit: (p.profit || 0) + (p.swap || 0) + (p.commission || 0),
    }));
  }

  async getOrders() {
    const list = await this.conn.getOrders();
    return list.map((o) => ({
      id: String(o.id), symbol: o.symbol, type: ORDER_TYPE[o.type] || o.type, volume: o.volume,
      openPrice: o.openPrice, sl: o.stopLoss, tp: o.takeProfit, magic: o.magic, time: new Date(o.time).toISOString(),
    }));
  }

  async getDeals(from, to) {
    const all = [];
    for (let offset = 0; offset < 10000; offset += 1000) {
      const res = await this.conn.getDealsByTimeRange(from, to, offset, 1000);
      const deals = (res && res.deals) || [];
      all.push(...deals);
      if (deals.length < 1000) break;
    }
    return all
      .filter((d) => d.type === 'DEAL_TYPE_BUY' || d.type === 'DEAL_TYPE_SELL')
      .map((d) => ({
        id: String(d.id), symbol: d.symbol, entry: ENTRY[d.entryType] || d.entryType,
        side: d.type === 'DEAL_TYPE_BUY' ? 'buy' : 'sell', volume: d.volume, price: d.price,
        profit: (d.profit || 0) + (d.swap || 0) + (d.commission || 0), time: new Date(d.time),
        magic: d.magic, positionId: d.positionId, reason: d.reason,
      }));
  }

  async placeStop(symbol, side, volume, openPrice, sl, tp, magic) {
    const fn = side === 'buy' ? 'createStopBuyOrder' : 'createStopSellOrder';
    const r = await this.conn[fn](symbol, volume, openPrice, sl, tp, { comment: 'IponBot', magic });
    return r.orderId;
  }

  async cancelOrder(id) {
    await this.conn.cancelOrder(id);
  }

  async closePosition(id) {
    await this.conn.closePosition(id, {});
  }

  async serverTime() {
    return new Date();
  }
}

module.exports = { MetaApiBroker };
