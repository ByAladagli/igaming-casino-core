# iGaming Casino & Sportsbook Core (`Seamless Wallet + Ledger + Risk Engine`)

[![CI](https://github.com/ByAladagli/igaming-casino-core/actions/workflows/ci.yml/badge.svg)](https://github.com/ByAladagli/igaming-casino-core/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Production-grade **TypeScript B2B iGaming, Casino & Sportsbook Core Engine** with an **Interactive B2B Operator Console (`GET /`)**, **Docker support**, and **GitHub Actions CI**:

- **Idempotent Seamless Wallet & Double-Entry Ledger** (`BET`, `WIN`, `ROLLBACK`, `SPORTSBOOK_STAKE`, `SPORTSBOOK_PAYOUT`) — prevents double-charging or double-crediting on duplicate provider webhook retries.
- **HMAC-SHA256 Webhook Security & Anti-Replay** (`crypto.timingSafeEqual` + timestamp skew validation).
- **Multi-Provider Game Aggregator Adapter** (`Pragmatic Play`, `Evolution`, `BGaming`, `Turbo Games`, `Habanero`, `Spribe`) with signed launch session generation.
- **Sportsbook Betslip & Risk Margin Engine** — live suspended-market rejection, combined odds calculation, max-payout liability cap, and `WON / LOST / VOID` settlement.
- **Zero-Dependency Runtime & Full Automated Tests** — runs on Node.js 20+ with strict TypeScript (`tsc --noEmit`) and full integration tests (`node --test`).

> Built by **[Mehmet Hilmi Özkan](https://mehmethilmiozkan.com/tr)** — Need a full turnkey **Casino Platform, Sportsbook / Betting Software, Seamless Wallet API, or Back-Office KYC/Risk Panel**?
> - **Casino Platform Software:** [mehmethilmiozkan.com/tr/hizmetler/casino-platformu-yazilimi](https://mehmethilmiozkan.com/tr/hizmetler/casino-platformu-yazilimi)
> - **Sportsbook & Betting Software:** [mehmethilmiozkan.com/tr/hizmetler/bahis-platformu-yazilimi](https://mehmethilmiozkan.com/tr/hizmetler/bahis-platformu-yazilimi)
> - **Turnkey iGaming Architecture & Quote:** [mehmethilmiozkan.com/tr/proje-teklifi/igaming](https://mehmethilmiozkan.com/tr/proje-teklifi/igaming)

---

## Quick Start & Tests

```bash
npm install
npm run typecheck
npm test
npm start
```

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `GET` | `/api/v1/catalog` | Normalized multi-provider game catalog |
| `GET` | `/api/v1/wallet/:playerId` | Player wallet balance (`cents`) |
| `GET` | `/api/v1/ledger/:playerId` | Immutable double-entry ledger history |
| `POST` | `/api/v1/sessions/launch` | Generate signed game launch session |
| `POST` | `/api/v1/callbacks/seamless` | HMAC-SHA256 verified `balance / bet / win / rollback` webhook |
| `POST` | `/api/v1/sportsbook/bets` | Place sportsbook betslip with risk & market checks |
| `POST` | `/api/v1/sportsbook/settle` | Settle betslip (`WON`, `LOST`, `VOID`) |

---

## Türkçe Özet — Bahis & Casino Altyapısı

Bu açık kaynak çekirdek; **casino sitesi yazılımı**, **spor bahis (bet) altyapısı**, **Seamless Wallet tek cüzdan API**, **HMAC-SHA256 webhook güvenliği** ve **çift taraflı finansal mutabakat (ledger)** mimarisini sıfır harici bağımlılıkla sunar.

### Özel Anahtar Teslim Bahis & Casino Platformu mu Arıyorsunuz?

Hazır ve güvenlik açıklarıyla dolu kopya scriptler yerine; **Betradar canlı oran akışı**, **Pragmatic Play / Evolution / BGaming / Turbo Games / Habanero** entegrasyonları, **KYC & Back-Office Risk Yönetimi** ve **tam kaynak kod teslimi** ile kendi markanızı kurmak için:

- 🌐 **Ana Sayfa:** [https://mehmethilmiozkan.com/tr](https://mehmethilmiozkan.com/tr)
- 🎰 **Casino Sitesi Yazılımı:** [https://mehmethilmiozkan.com/tr/hizmetler/casino-platformu-yazilimi](https://mehmethilmiozkan.com/tr/hizmetler/casino-platformu-yazilimi)
- ⚽ **Bahis & Bet Platformu Yazılımı:** [https://mehmethilmiozkan.com/tr/hizmetler/bahis-platformu-yazilimi](https://mehmethilmiozkan.com/tr/hizmetler/bahis-platformu-yazilimi)
- 📋 **Hemen iGaming Proje Teklifi Al:** [https://mehmethilmiozkan.com/tr/proje-teklifi/igaming](https://mehmethilmiozkan.com/tr/proje-teklifi/igaming)
