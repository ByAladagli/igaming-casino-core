import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { verifyHmacSignature } from "./security/hmac.js";
import { WalletLedgerEngine } from "./ledger/wallet-engine.js";
import { CATALOG, GameAggregator } from "./providers/aggregator.js";
import { SportsbookRiskEngine } from "./sportsbook/risk-engine.js";
import { simulateSlotSpins } from "./math/rtp-simulator.js";
import { buildOpenApiSpec } from "./openapi.js";
import { BonusWageringEngine } from "./bonus/bonus-engine.js";
import type { Currency, OddsSelection, ProviderCode, SeamlessTransactionRequest } from "./types.js";

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function createAppServer(options?: { webhookSecret?: string; dataFilePath?: string }) {
  const secret = options?.webhookSecret ?? process.env.WEBHOOK_SECRET ?? "dev_secret_change_in_prod";
  const ledger = new WalletLedgerEngine(options?.dataFilePath);
  const aggregator = new GameAggregator();
  const sportsbook = new SportsbookRiskEngine(ledger);
  const bonusEngine = new BonusWageringEngine();

  // Seed a demo player for quick local evaluation
  ledger.ensureWallet("player_demo_1", "TRY", 1_000_000);

  const server = createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;

    if (method === "GET" && (path === "/" || path === "/index.html")) {
      try {
        const html = readFileSync(join(process.cwd(), "public", "index.html"), "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        return res.end(html);
      } catch {
        return sendJson(res, 200, { ok: true, service: "igaming-casino-core" });
      }
    }

    if (method === "GET" && path === "/health") {
      return sendJson(res, 200, { ok: true, service: "igaming-casino-core" });
    }

    if (method === "GET" && path === "/api/v1/stream/odds") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      const tick = {
        matchId: "SL-2026-1",
        home: 1.85,
        draw: 3.4,
        away: 4.2,
        ts: new Date().toISOString(),
      };
      res.write(`event: odds\ndata: ${JSON.stringify(tick)}\n\n`);
      return res.end();
    }

    if (method === "GET" && path === "/openapi.json") {
      return sendJson(res, 200, buildOpenApiSpec());
    }

    if (method === "GET" && path === "/docs") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(`<!doctype html><html><head><meta charset="utf-8"><title>API Docs — iGaming Core</title><link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script><script>SwaggerUIBundle({url:"/openapi.json",dom_id:"#swagger-ui"});</script></body></html>`);
    }

    if (method === "POST" && path === "/api/v1/bonuses/grant") {
      try {
        const body = JSON.parse(await readBody(req)) as { playerId?: string; amountCents?: number; rolloverMultiplier?: number };
        if (!body.playerId || !body.amountCents) return sendJson(res, 400, { ok: false, error: "MISSING_FIELDS" });
        const grant = bonusEngine.grantBonus(body.playerId, body.amountCents, body.rolloverMultiplier ?? 10);
        return sendJson(res, 200, { ok: true, bonus: grant });
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: (e as Error).message });
      }
    }

    if (method === "GET" && path.startsWith("/api/v1/bonuses/")) {
      const playerId = decodeURIComponent(path.slice("/api/v1/bonuses/".length));
      return sendJson(res, 200, { ok: true, bonuses: bonusEngine.getPlayerBonuses(playerId) });
    }

    if (method === "POST" && path === "/api/v1/math/simulate") {
      try {
        const body = JSON.parse(await readBody(req)) as { spins?: number; betPerSpinCents?: number };
        const result = simulateSlotSpins(body.spins ?? 10_000, body.betPerSpinCents ?? 100);
        return sendJson(res, 200, { ok: true, result });
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: (e as Error).message });
      }
    }

    if (method === "GET" && path === "/api/v1/catalog") {
      return sendJson(res, 200, { ok: true, games: CATALOG });
    }

    if (method === "GET" && path.startsWith("/api/v1/wallet/")) {
      const playerId = decodeURIComponent(path.slice("/api/v1/wallet/".length));
      if (!playerId) return sendJson(res, 400, { error: "PLAYER_ID_REQUIRED" });
      return sendJson(res, 200, { ok: true, wallet: ledger.getBalance(playerId) });
    }

    if (method === "GET" && path.startsWith("/api/v1/ledger/")) {
      const playerId = decodeURIComponent(path.slice("/api/v1/ledger/".length));
      if (!playerId) return sendJson(res, 400, { error: "PLAYER_ID_REQUIRED" });
      return sendJson(res, 200, { ok: true, entries: ledger.getLedger(playerId) });
    }

    if (method === "POST" && path === "/api/v1/sessions/launch") {
      try {
        const body = JSON.parse(await readBody(req)) as {
          playerId?: string;
          provider?: ProviderCode;
          gameId?: string;
          currency?: Currency;
          lobbyUrl?: string;
        };
        if (!body.playerId || !body.provider || !body.gameId) {
          return sendJson(res, 400, { error: "MISSING_FIELDS" });
        }
        const session = aggregator.launchGame({
          playerId: body.playerId,
          provider: body.provider,
          gameId: body.gameId,
          currency: body.currency ?? "TRY",
          lobbyUrl: body.lobbyUrl ?? "https://mehmethilmiozkan.com/tr/hizmetler/casino-platformu-yazilimi",
          signingSecret: secret,
        });
        return sendJson(res, 200, { ok: true, session });
      } catch {
        return sendJson(res, 400, { error: "INVALID_JSON" });
      }
    }

    if (method === "POST" && path === "/api/v1/callbacks/seamless") {
      const raw = await readBody(req);
      const sigCheck = verifyHmacSignature({
        payload: raw,
        signature: req.headers["x-signature"] as string | undefined,
        timestampHeader: req.headers["x-timestamp"] as string | undefined,
        secret,
      });
      if (!sigCheck.ok) {
        return sendJson(res, 401, { ok: false, error: sigCheck.reason });
      }
      try {
        const tx = JSON.parse(raw) as SeamlessTransactionRequest;
        const result = ledger.processSeamless(tx);
        if (result.ok && !result.idempotentReplay && tx.action === "bet") {
          bonusEngine.recordWager(tx.playerId, tx.amountCents);
        }
        return sendJson(res, result.ok ? 200 : 422, result);
      } catch {
        return sendJson(res, 400, { ok: false, error: "INVALID_JSON" });
      }
    }

    if (method === "POST" && path === "/api/v1/sportsbook/bets") {
      try {
        const body = JSON.parse(await readBody(req)) as {
          playerId?: string;
          stakeCents?: number;
          currency?: Currency;
          selections?: OddsSelection[];
        };
        if (!body.playerId || typeof body.stakeCents !== "number" || !Array.isArray(body.selections)) {
          return sendJson(res, 400, { error: "MISSING_FIELDS" });
        }
        const result = sportsbook.placeBet({
          playerId: body.playerId,
          stakeCents: body.stakeCents,
          currency: body.currency ?? "TRY",
          selections: body.selections,
        });
        return sendJson(res, result.ok ? 200 : 422, result);
      } catch {
        return sendJson(res, 400, { error: "INVALID_JSON" });
      }
    }

    if (method === "POST" && path === "/api/v1/sportsbook/settle") {
      try {
        const body = JSON.parse(await readBody(req)) as {
          betId?: string;
          outcome?: "WON" | "LOST" | "VOID";
        };
        if (!body.betId || !body.outcome) {
          return sendJson(res, 400, { error: "MISSING_FIELDS" });
        }
        const result = sportsbook.settleBet(body.betId, body.outcome);
        return sendJson(res, result.ok ? 200 : 422, result);
      } catch {
        return sendJson(res, 400, { error: "INVALID_JSON" });
      }
    }

    return sendJson(res, 404, { error: "NOT_FOUND" });
  });

  return { server, ledger, aggregator, sportsbook };
}

const isMain = process.argv[1]?.endsWith("server.js") || process.argv[1]?.endsWith("server.ts");
if (isMain) {
  const port = Number(process.env.PORT ?? 4200);
  const { server } = createAppServer();
  server.listen(port, () => {
    console.log(`iGaming Casino Core API listening on http://127.0.0.1:${port}`);
  });
}
