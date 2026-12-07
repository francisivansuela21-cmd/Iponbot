# IponBot 🤖: Trading app para sa Exness (EURUSD / GBPUSD)

```
📱 IponBot app (Android)      ← dito ka: login, Start/Stop, settings, kita, history
        ↓
☁️ IponBot server (24/7)       ← ang "utak": dito tumatakbo ang bot
        ↓
🔌 MetaApi (metaapi.cloud)     ← tulay papunta sa MT5
        ↓
🏦 Exness MT5 account mo
```

## Mga folder
| Folder | Ano ito |
|---|---|
| `app/` | Ang Android app (Expo / React Native) |
| `server/` | Ang bot server (Node.js) |
| `IponBot.mq5`, `GABAY.md` | Lumang bersyon: MT5 EA (opsyonal, para sa backtest sa MT5) |

## Paano gumagana ang bot (strategy)
1. Tinitingnan ang high/low ng huling 1 oras (12 na M5 candles).
2. Naglalagay ng **BUY STOP** sa ibabaw at **SELL STOP** sa ilalim.
3. Pag na-trigger ang isa, binubura ang kabila.
4. **Sinasara agad pag +$1** (puwedeng baguhin).
5. May **stop loss** bawat trade (10 pips ≈ $1 sa 0.01 lot). Walang martingale, walang grid.
6. **Tumitigil para sa araw** pag +$2 na ang kita o -$2 ang talo.
7. Nagte-trade lang ng **3PM hanggang 1AM** (oras sa PH), at umiiwas sa malalaking balita.

---

## HAKBANG 1: Patakbuhin ang server (VPS)
Kailangan ng maliit na server na laging bukas, hal. isang VPS sa **Singapore** (~$4–6 kada buwan: DigitalOcean, Vultr, Hetzner, atbp.).

Sa VPS (Ubuntu):
```bash
# install Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
# kopyahin ang server/ folder sa VPS, tapos:
cd server
npm ci --omit=dev
cp .env.example .env
nano .env          # ilagay ang APP_PASSWORD at METAAPI_TOKEN
npm start
```
Para tuloy-tuloy kahit mag-restart ang VPS, gumamit ng `pm2`:
```bash
sudo npm i -g pm2 && pm2 start npm --name iponbot -- start && pm2 save && pm2 startup
```
O gamit ang Docker: `docker build -t iponbot . && docker run -d --restart always --env-file .env -p 8080:8080 -v iponbot-data:/data iponbot`

**Mahalaga sa seguridad:** gumamit ng mahabang `APP_PASSWORD`. Kung kaya, maglagay ng HTTPS (hal. Caddy o Cloudflare Tunnel) para encrypted ang koneksyon mula sa phone mo.

## HAKBANG 2: MetaApi token (para sa totoong Exness account)
1. Gumawa ng account sa **metaapi.cloud**.
2. Kunin ang **API token** at ilagay sa `.env` bilang `METAAPI_TOKEN`.
3. I-restart ang server.

Hindi ito kailangan para sa **Simulation** mode. Puwede mo nang subukan ang app nang wala ito.

## HAKBANG 3: Notifications (opsyonal, sa Telegram)
1. Sa Telegram, kausapin ang **@BotFather** → `/newbot` → kunin ang token → `TELEGRAM_BOT_TOKEN`.
2. Mag-send ng kahit anong message sa bago mong bot, tapos buksan ang `https://api.telegram.org/bot<TOKEN>/getUpdates` para makita ang `chat.id` → `TELEGRAM_CHAT_ID`.
3. Makakatanggap ka ng: "PUMASOK BUY EURUSD…", "SARADO EURUSD +$1.00", "TAPOS NA para ngayong araw! 🎉"

## HAKBANG 4: I-install ang app sa phone (Realme 6 Pro)
1. I-download ang `IponBot.apk` sa phone.
2. Buksan ito. Kung magtanong ang Android, payagan ang "Install unknown apps" para sa file manager o browser.
3. Buksan ang IponBot → ilagay ang **server address** (hal. `123.45.67.89:8080`) at ang **APP_PASSWORD**.
4. **Account** tab → **Gamitin ang Simulation** para subukan, o **I-connect ang Exness** gamit ang DEMO account.
5. **Home** → **START**. 🚀

## Plano bago mag-real money
- [ ] 1 linggo: Simulation, para matutunan ang app
- [ ] 2–4 linggo: Exness **DEMO** account na may $50
- [ ] Tingnan ang History: positive ba ang kabuuan? Ilang % ang win rate?
- [ ] Kung maganda: real account, maliit muna ($50), parehas na settings

> ⚠️ Walang bot na garantisadong kumikita. Ilagay lang ang perang kaya mong mawala.

---

## Para sa developer
- Server tests: `cd server && npm test`
- App typecheck: `cd app && npx tsc --noEmit`
- APK (local, kailangan ng Android SDK): `cd app && npx expo prebuild -p android && cd android && ./gradlew assembleRelease`
- APK (cloud, kailangan ng Expo account): `cd app && npx eas-cli build -p android --profile apk`
