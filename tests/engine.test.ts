import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { signPayload, verifyHmacSignature } from "../dist/security/hmac.js";
import { WalletLedgerEngine } from "../dist/ledger/wallet-engine.js";
import { SportsbookRiskEngine } from "../dist/sportsbook/risk-engine.js";
import { BonusWageringEngine } from "../dist/bonus/bonus-engine.js";
import { createAppServer } from "../dist/server.js";

test("HMAC signature verifies valid payload and rejects tampered or expired requests", () => {
  const secret = "test_secret_key";
  const payload = JSON.stringify({ transactionId: "tx_1", amountCents: 500 });
  const ts = Math.floor(Date.now() / 1000);
  const sig = signPayload(payload, secret, ts);

  assert.equal(
    verifyHmacSignature({ payload, signature: sig, timestampHeader: String(ts), secret }).ok,
    true,
  );
  assert.equal(
    verifyHmacSignature({ payload: payload + " ", signature: sig, timestampHeader: String(ts), secret }).reason,
    "INVALID_SIGNATURE",
  );
  assert.equal(
    verifyHmacSignature({ payload, signature: sig, timestampHeader: String(ts - 600), secret }).reason,
    "EXPIRED_TIMESTAMP",
  );
});

test("Seamless wallet enforces idempotency on bet, win, and rollback", () => {
  const ledger = new WalletLedgerEngine();
  ledger.ensureWallet("p1", "TRY", 10_000);

  const bet1 = ledger.processSeamless({
    transactionId: "tx_bet_1",
    roundId: "rnd_1",
    playerId: "p1",
    provider: "bgaming",
    gameId: "bg_aztec_megaways",
    action: "bet",
    amountCents: 2_500,
    currency: "TRY",
  });
  assert.equal(bet1.ok, true);
  assert.equal(bet1.balanceCents, 7_500);
  assert.equal(bet1.idempotentReplay, false);

  // Duplicate bet webhook must NOT double-debit
  const bet1Replay = ledger.processSeamless({
    transactionId: "tx_bet_1",
    roundId: "rnd_1",
    playerId: "p1",
    provider: "bgaming",
    gameId: "bg_aztec_megaways",
    action: "bet",
    amountCents: 2_500,
    currency: "TRY",
  });
  assert.equal(bet1Replay.ok, true);
  assert.equal(bet1Replay.balanceCents, 7_500);
  assert.equal(bet1Replay.idempotentReplay, true);

  // Win credit
  const win1 = ledger.processSeamless({
    transactionId: "tx_win_1",
    roundId: "rnd_1",
    playerId: "p1",
    provider: "bgaming",
    gameId: "bg_aztec_megaways",
    action: "win",
    amountCents: 6_000,
    currency: "TRY",
  });
  assert.equal(win1.ok, true);
  assert.equal(win1.balanceCents, 13_500);

  // Rollback a separate round
  ledger.processSeamless({
    transactionId: "tx_bet_2",
    roundId: "rnd_2",
    playerId: "p1",
    provider: "pragmatic",
    gameId: "vs20olympx",
    action: "bet",
    amountCents: 1_500,
    currency: "TRY",
  });
  assert.equal(ledger.getBalance("p1").balanceCents, 12_000);

  const rb = ledger.processSeamless({
    transactionId: "tx_rb_2",
    roundId: "rnd_2",
    playerId: "p1",
    provider: "pragmatic",
    gameId: "vs20olympx",
    action: "rollback",
    amountCents: 1_500,
    currency: "TRY",
  });
  assert.equal(rb.ok, true);
  assert.equal(rb.balanceCents, 13_500);

  // Second rollback with different txId on same round must be rejected
  const rbAgain = ledger.processSeamless({
    transactionId: "tx_rb_2_dup",
    roundId: "rnd_2",
    playerId: "p1",
    provider: "pragmatic",
    gameId: "vs20olympx",
    action: "rollback",
    amountCents: 1_500,
    currency: "TRY",
  });
  assert.equal(rbAgain.ok, false);
  assert.equal(rbAgain.error, "ALREADY_ROLLED_BACK");
});

test("Sportsbook risk engine blocks suspended markets, enforces max payout, and settles wins", () => {
  const ledger = new WalletLedgerEngine();
  ledger.ensureWallet("bettor_1", "TRY", 100_000);
  const sb = new SportsbookRiskEngine(ledger);

  const suspended = sb.placeBet({
    playerId: "bettor_1",
    stakeCents: 5_000,
    currency: "TRY",
    selections: [{ matchId: "m1", market: "1X2", selection: "1", odds: 2.1, suspended: true }],
  });
  assert.equal(suspended.ok, false);
  assert.equal(suspended.error, "MARKET_SUSPENDED");

  const valid = sb.placeBet({
    playerId: "bettor_1",
    stakeCents: 10_000,
    currency: "TRY",
    selections: [
      { matchId: "m1", market: "1X2", selection: "1", odds: 2.0, suspended: false },
      { matchId: "m2", market: "O/U", selection: "Over 2.5", odds: 1.85, suspended: false },
    ],
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.bet?.potentialPayoutCents, 37_000);
  assert.equal(ledger.getBalance("bettor_1").balanceCents, 90_000);

  const settled = sb.settleBet(valid.bet!.betId, "WON");
  assert.equal(settled.ok, true);
  assert.equal(settled.bet?.status, "WON");
  assert.equal(ledger.getBalance("bettor_1").balanceCents, 127_000);
});

test("HTTP server handles health, signed seamless callbacks, and rejects unsigned requests", async () => {
  const secret = "http_test_secret";
  const { server } = createAppServer({ webhookSecret: secret });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const uiRes = await fetch(`${base}/`);
    assert.equal(uiRes.status, 200);
    const uiHtml = await uiRes.text();
    assert.ok(uiHtml.includes("iGaming Casino"));

    const health = await fetch(`${base}/health`).then((r) => r.json() as Promise<{ ok: boolean }>);
    assert.equal(health.ok, true);

    const spec = await fetch(`${base}/openapi.json`).then((r) => r.json() as Promise<{ openapi: string; paths: Record<string, unknown> }>);
    assert.equal(spec.openapi, "3.0.3");
    assert.ok("/api/v1/math/simulate" in spec.paths);

    const sim = await fetch(`${base}/api/v1/math/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spins: 2000, betPerSpinCents: 100 }),
    }).then((r) => r.json() as Promise<{ ok: boolean; result: { spins: number; observedRtpPercent: number } }>);
    assert.equal(sim.ok, true);
    assert.equal(sim.result.spins, 2000);
    assert.ok(sim.result.observedRtpPercent > 20 && sim.result.observedRtpPercent < 250);

    const docsRes = await fetch(`${base}/docs`);
    assert.equal(docsRes.status, 200);
    assert.ok((await docsRes.text()).includes("SwaggerUIBundle"));

    const bonus = new BonusWageringEngine();
    const grant = bonus.grantBonus("player_demo_1", 5000, 5);
    assert.equal(grant.requiredTurnoverCents, 25000);
    bonus.recordWager("player_demo_1", 25000);
    assert.equal(bonus.getPlayerBonuses("player_demo_1")[0].status, "COMPLETED");

    const oddsStream = await fetch(`${base}/api/v1/stream/odds`);
    assert.equal(oddsStream.status, 200);
    assert.ok((await oddsStream.text()).includes("event: odds"));

    const tmpDir = mkdtempSync(join(tmpdir(), "igaming-persist-"));
    try {
      const snap = join(tmpDir, "ledger.json");
      const l1 = new WalletLedgerEngine(snap);
      l1.ensureWallet("persisted_user", "TRY", 50_000);
      l1.processSeamless({
        transactionId: "p_tx_1",
        roundId: "p_rnd_1",
        playerId: "persisted_user",
        provider: "bgaming",
        gameId: "bg_aztec_megaways",
        action: "bet",
        amountCents: 10_000,
        currency: "TRY",
      });
      const l2 = new WalletLedgerEngine(snap);
      assert.equal(l2.getBalance("persisted_user").balanceCents, 40_000);
      assert.equal(l2.getLedger("persisted_user").length, 2);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }

    const payload = JSON.stringify({
      transactionId: "http_tx_1",
      roundId: "http_rnd_1",
      playerId: "player_demo_1",
      provider: "evolution",
      gameId: "evo_lightning_roulette",
      action: "bet",
      amountCents: 50_000,
      currency: "TRY",
    });

    // Unsigned request -> 401
    const unauth = await fetch(`${base}/api/v1/callbacks/seamless`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
    assert.equal(unauth.status, 401);

    // Signed request -> 200
    const ts = Math.floor(Date.now() / 1000);
    const sig = signPayload(payload, secret, ts);
    const authRes = await fetch(`${base}/api/v1/callbacks/seamless`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-timestamp": String(ts),
        "x-signature": sig,
      },
      body: payload,
    });
    assert.equal(authRes.status, 200);
    const authJson = (await authRes.json()) as { ok: boolean; balanceCents: number };
    assert.equal(authJson.ok, true);
    assert.equal(authJson.balanceCents, 950_000);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
