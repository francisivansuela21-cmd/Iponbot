'use strict';
const crypto = require('crypto');
const express = require('express');
const { config, DEFAULT_SETTINGS, SETTING_LIMITS, ALLOWED_SYMBOLS } = require('./config');
const store = require('./store');
const news = require('./news');
const { event } = require('./notify');
const { Bot } = require('./bot');

if (!config.appPassword || config.appPassword.length < 8) {
  console.error('ERROR: Ilagay ang APP_PASSWORD (hindi bababa sa 8 characters). Halimbawa: APP_PASSWORD="mahabangPassword123" npm start');
  process.exit(1);
}

store.load();
const bot = new Bot();
const app = express();
app.set('trust proxy', 'loopback'); // para tama ang IP sa likod ng Caddy (HTTPS)
app.use(express.json({ limit: '20kb' }));

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => res.status(400).json({ error: e.message }));
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

// ---- login (with simple brute-force protection) ----
const attempts = new Map();
app.post('/api/login', (req, res) => {
  const ip = req.ip;
  const a = attempts.get(ip) || { n: 0, until: 0 };
  if (a.until > Date.now()) return res.status(429).json({ error: 'Masyadong maraming mali. Subukan ulit pagkalipas ng 15 minuto.' });
  const given = Buffer.from(String((req.body && req.body.password) || ''));
  const real = Buffer.from(config.appPassword);
  const ok = given.length === real.length && crypto.timingSafeEqual(given, real);
  if (!ok) {
    a.n++;
    if (a.n >= 5) { a.until = Date.now() + 15 * 60000; a.n = 0; }
    attempts.set(ip, a);
    return res.status(401).json({ error: 'Mali ang password.' });
  }
  attempts.delete(ip);
  const token = crypto.randomBytes(32).toString('hex');
  const s = store.get();
  s.tokens.unshift({ hash: hash(token), created: new Date().toISOString() });
  s.tokens = s.tokens.slice(0, 10);
  store.save();
  res.json({ token });
});

app.get('/api/health', (req, res) => res.json({ ok: true, app: 'IponBot' }));

// ---- everything below needs the token ----
app.use('/api', (req, res, next) => {
  const t = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (t && store.get().tokens.some((x) => x.hash === hash(t))) return next();
  res.status(401).json({ error: 'Kailangan mag-login ulit.' });
});

app.post('/api/logout', (req, res) => {
  const h = hash(String(req.headers.authorization || '').replace(/^Bearer /, ''));
  const s = store.get();
  s.tokens = s.tokens.filter((x) => x.hash !== h);
  store.save();
  res.json({ ok: true });
});

app.get('/api/status', (req, res) => res.json({ ...bot.snapshot(), metaapiReady: !!config.metaapiToken }));

app.post('/api/start', wrap(async (req, res) => { bot.start(); res.json(bot.snapshot()); }));
app.post('/api/stop', wrap(async (req, res) => { await bot.stop(); res.json(bot.snapshot()); }));
app.post('/api/close-all', wrap(async (req, res) => { await bot.closeAll(); res.json(bot.snapshot()); }));

app.get('/api/settings', (req, res) => res.json({ settings: store.get().settings, defaults: DEFAULT_SETTINGS, limits: SETTING_LIMITS, allowedSymbols: ALLOWED_SYMBOLS }));

app.put('/api/settings', wrap(async (req, res) => {
  const input = req.body || {};
  const next = { ...store.get().settings };
  for (const [k, [min, max]] of Object.entries(SETTING_LIMITS)) {
    if (input[k] === undefined) continue;
    const v = Number(input[k]);
    if (!Number.isFinite(v) || v < min || v > max) throw new Error(`Mali ang value ng ${k} (dapat ${min} hanggang ${max}).`);
    next[k] = v;
  }
  for (const k of ['closeAtEndHour', 'useNewsFilter']) if (input[k] !== undefined) next[k] = !!input[k];
  if (input.symbols !== undefined) {
    if (!Array.isArray(input.symbols) || !input.symbols.length) throw new Error('Pumili ng kahit isang pair.');
    const syms = [...new Set(input.symbols.map(String))];
    for (const sym of syms) if (!ALLOWED_SYMBOLS.includes(sym)) throw new Error('Hindi suportado ang ' + sym);
    next.symbols = syms;
  }
  if (next.startHourUTC >= next.endHourUTC) throw new Error('Dapat mas maaga ang simula kaysa sa tapos na oras.');
  if (next.minRangePips >= next.maxRangePips) throw new Error('Dapat mas maliit ang min range kaysa sa max range.');
  for (const k of ['rangeBars', 'maxTradesPerDay', 'startHourUTC', 'endHourUTC', 'fridayStopHourUTC']) next[k] = Math.round(next[k]);
  store.get().settings = next;
  store.save();
  event('settings', 'Binago ang settings.');
  res.json({ settings: next });
}));

app.post('/api/broker/sim', wrap(async (req, res) => {
  await bot.connectSim();
  res.json(bot.snapshot());
}));

app.post('/api/broker/exness', wrap(async (req, res) => {
  const { login, password, server } = req.body || {};
  if (!/^\d{4,12}$/.test(String(login || ''))) throw new Error('Ilagay ang tamang MT5 login number.');
  if (!password) throw new Error('Ilagay ang MT5 trading password.');
  if (!/^[\w.\-]{3,64}$/.test(String(server || ''))) throw new Error('Ilagay ang tamang server (hal. Exness-MT5Trial8).');
  await bot.connectExness({ login: String(login), password: String(password), server: String(server) });
  res.json(bot.snapshot());
}));

app.post('/api/broker/disconnect', wrap(async (req, res) => {
  if (store.get().running) await bot.stop();
  await bot.disconnect({ forget: true });
  event('broker', 'Tinanggal ang broker account sa app.');
  res.json(bot.snapshot());
}));

app.get('/api/history', wrap(async (req, res) => {
  const days = Math.min(90, Math.max(1, Number(req.query.days) || 30));
  res.json(await bot.history(days));
}));

app.get('/api/events', (req, res) => res.json({ events: store.get().events.slice(0, 100) }));

app.get('/api/news', wrap(async (req, res) => res.json(await news.upcoming(store.get().settings.symbols))));

app.listen(config.port, config.host, () => {
  console.log(`IponBot server tumatakbo sa port ${config.port}`);
  bot.restore();
});
