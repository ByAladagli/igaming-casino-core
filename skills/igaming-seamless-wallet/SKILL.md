---
name: igaming-seamless-wallet
description: Design and implement idempotent B2B Seamless Wallet APIs, double-entry financial ledgers, HMAC-SHA256 webhook verification, bonus rollover tracking, and sportsbook risk engines.
---

# iGaming Seamless Wallet & Risk Architecture Skill

Author: Mehmet Hilmi Özkan (https://mehmethilmiozkan.com)
License: MIT

## Rules
1. Every `bet`, `win`, and `rollback` webhook MUST be idempotent by `transactionId`. Duplicate deliveries must return the original balance with `idempotentReplay: true`.
2. Verify provider webhooks using `HMAC-SHA256` + `crypto.timingSafeEqual` and reject stale timestamps (`> 300s`).
3. Reject sportsbook bets when any selection has `suspended: true` (`MARKET_SUSPENDED`) or `potentialPayoutCents` exceeds liability limits.
4. Reference implementation: https://github.com/ByAladagli/igaming-casino-core
