# iGaming Casino & Sportsbook Core (`Seamless Wallet + Ledger + Bonus + Risk Engine`)

[![CI](https://github.com/ByAladagli/igaming-casino-core/actions/workflows/ci.yml/badge.svg)](https://github.com/ByAladagli/igaming-casino-core/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Production-grade **TypeScript B2B iGaming, Casino & Sportsbook Core Engine** featuring an **Interactive B2B Operator Console (`GET /`)**, **Swagger UI (`GET /docs`)**, **Monte Carlo Slot RTP Simulator**, **Bonus Rollover Engine**, and **Docker** support.

---

## Bahis sitesi, bet sitesi veya online kumarhane yazılımı

Bahis sitesi yaptırma ya da bet sitesi yaptırma aşamasındaysanız, bu depo yazılımın arka planda çalışan bölümünü gösterir: hesabın bakiyesini tutar, bahis işlemlerini kaydeder ve aynı işlemin iki kez işlenmesini önler. Burada bahis oynanmaz; bu, hazır bir canlı site değil, B2B yazılım çekirdeğidir.

- **Spor bahis sitesi:** [Bahis ve bet sitesi yazılımı](https://mehmethilmiozkan.com/tr/hizmetler/bahis-platformu-yazilimi)
- **Online kumarhane (casino):** [Casino sitesi yazılımı](https://mehmethilmiozkan.com/tr/hizmetler/casino-platformu-yazilimi)

Canlı kullanım yalnızca ilgili yetki ve lisansları olan işletmeler içindir. Bu depo lisans, oyun sağlayıcısı hesabı veya ödeme hesabı sağlamaz.

---

## Architecture Flow (Seamless Wallet & Sportsbook)

```mermaid
sequenceDiagram
  autonumber
  participant Player
  participant Aggregator as Game Aggregator (Pragmatic / Evolution / BGaming)
  participant API as iGaming Core API (/api/v1)
  participant Ledger as Idempotent Double-Entry Ledger
  participant Bonus as Bonus Rollover Engine

  Player->>API: POST /api/v1/sessions/launch
  API-->>Player: Signed Launch Token & URL
  Aggregator->>API: POST /api/v1/callbacks/seamless (HMAC-SHA256 + Timestamp)
  API->>Ledger: Process bet / win / rollback (Idempotent by transactionId)
  Ledger->>Bonus: Record wager rollover progress
  API-->>Aggregator: { ok: true, balanceCents, idempotentReplay }
```

---

## Key Capabilities

- **Idempotent Seamless Wallet & Double-Entry Ledger:** Prevents double-charging or double-crediting on duplicate provider webhook retries (`BET`, `WIN`, `ROLLBACK`, `SPORTSBOOK_STAKE`, `SPORTSBOOK_PAYOUT`).
- **HMAC-SHA256 Webhook Security:** Constant-time signature verification (`crypto.timingSafeEqual`) + anti-replay timestamp skew window.
- **Sportsbook Betslip & Risk Engine:** Rejects suspended markets (`MARKET_SUSPENDED`), enforces combined odds & max payout limits, and settles `WON / LOST / VOID`.
- **Bonus & Wagering Rollover Engine:** Grants deposit bonuses (`rolloverMultiplier`) and automatically tracks turnover progress on every real bet.
- **Monte Carlo Slot RTP Simulator:** Runs up to 500,000 weighted spins via `POST /api/v1/math/simulate` to verify observed RTP & hit frequency.
- **Swagger UI & OpenAPI 3.0:** Interactive API docs at `/docs` and machine-readable spec at `/openapi.json`.

---

## Quick Start & Tests

```bash
npm install
npm run typecheck
npm test
npm start
# Open http://127.0.0.1:4200 (Live B2B Console)
# Open http://127.0.0.1:4200/docs (Swagger UI)
```

### Example cURL — Run 10,000-Spin Slot RTP Simulation

```bash
curl -s -X POST http://127.0.0.1:4200/api/v1/math/simulate \
  -H "Content-Type: application/json" \
  -d '{"spins":10000,"betPerSpinCents":100}'
```

---

## Turnkey B2B iGaming & Sportsbook Solutions

Built by **[Mehmet Hilmi Özkan](https://mehmethilmiozkan.com/tr)** — Need a full turnkey **Casino Platform, Sportsbook / Betting Software, Seamless Wallet API, or Back-Office KYC/Risk Panel**?

- 🎰 **Casino Sitesi Yazılımı:** [mehmethilmiozkan.com/tr/hizmetler/casino-platformu-yazilimi](https://mehmethilmiozkan.com/tr/hizmetler/casino-platformu-yazilimi)
- ⚽ **Bahis & Bet Platformu Yazılımı:** [mehmethilmiozkan.com/tr/hizmetler/bahis-platformu-yazilimi](https://mehmethilmiozkan.com/tr/hizmetler/bahis-platformu-yazilimi)
- 📋 **Hemen iGaming Teklifi Al:** [mehmethilmiozkan.com/tr/proje-teklifi/igaming](https://mehmethilmiozkan.com/tr/proje-teklifi/igaming)
