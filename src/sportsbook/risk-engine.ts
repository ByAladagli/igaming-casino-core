import { randomUUID } from "node:crypto";
import type { Currency, OddsSelection, SportsbookBet } from "../types.js";
import type { WalletLedgerEngine } from "../ledger/wallet-engine.js";

export interface RiskConfig {
  minStakeCents: number;
  maxStakeCents: number;
  maxPayoutCents: number;
  maxSelections: number;
}

const DEFAULT_RISK: RiskConfig = {
  minStakeCents: 1000, // 10.00
  maxStakeCents: 5_000_000, // 50,000.00
  maxPayoutCents: 25_000_000, // 250,000.00
  maxSelections: 15,
};

export class SportsbookRiskEngine {
  private readonly bets = new Map<string, SportsbookBet>();

  constructor(
    private readonly ledger: WalletLedgerEngine,
    private readonly config: RiskConfig = DEFAULT_RISK,
  ) {}

  public placeBet(params: {
    playerId: string;
    stakeCents: number;
    currency: Currency;
    selections: OddsSelection[];
  }): { ok: boolean; bet?: SportsbookBet; error?: string } {
    const { playerId, stakeCents, currency, selections } = params;

    if (!selections.length || selections.length > this.config.maxSelections) {
      return { ok: false, error: "INVALID_SELECTIONS_COUNT" };
    }

    if (selections.some((s) => s.suspended)) {
      return { ok: false, error: "MARKET_SUSPENDED" };
    }

    if (selections.some((s) => !Number.isFinite(s.odds) || s.odds < 1.01)) {
      return { ok: false, error: "INVALID_ODDS" };
    }

    if (!Number.isInteger(stakeCents) || stakeCents < this.config.minStakeCents || stakeCents > this.config.maxStakeCents) {
      return { ok: false, error: "STAKE_OUT_OF_LIMITS" };
    }

    const combinedOdds = Number(selections.reduce((acc, s) => acc * s.odds, 1).toFixed(4));
    const potentialPayoutCents = Math.round(stakeCents * combinedOdds);
    if (potentialPayoutCents > this.config.maxPayoutCents) {
      return { ok: false, error: "MAX_PAYOUT_EXCEEDED" };
    }

    const betId = `sb_${randomUUID().slice(0, 12)}`;
    const debit = this.ledger.debitCustom(
      playerId,
      stakeCents,
      `sb_stake_${betId}`,
      betId,
      "SPORTSBOOK_STAKE",
      "betradar",
    );
    if (!debit.ok) {
      return { ok: false, error: debit.error ?? "DEBIT_FAILED" };
    }

    const bet: SportsbookBet = {
      betId,
      playerId,
      stakeCents,
      potentialPayoutCents,
      combinedOdds,
      currency,
      selections,
      status: "OPEN",
      createdAt: new Date().toISOString(),
    };
    this.bets.set(betId, bet);
    return { ok: true, bet };
  }

  public settleBet(betId: string, outcome: "WON" | "LOST" | "VOID"): { ok: boolean; bet?: SportsbookBet; error?: string } {
    const bet = this.bets.get(betId);
    if (!bet) return { ok: false, error: "BET_NOT_FOUND" };
    if (bet.status !== "OPEN") return { ok: false, error: "ALREADY_SETTLED" };

    bet.status = outcome;
    bet.settledAt = new Date().toISOString();

    if (outcome === "WON") {
      this.ledger.creditCustom(
        bet.playerId,
        bet.potentialPayoutCents,
        `sb_win_${bet.betId}`,
        bet.betId,
        "SPORTSBOOK_PAYOUT",
        "betradar",
      );
    } else if (outcome === "VOID") {
      this.ledger.creditCustom(
        bet.playerId,
        bet.stakeCents,
        `sb_void_${bet.betId}`,
        bet.betId,
        "SPORTSBOOK_PAYOUT",
        "betradar",
      );
    }

    return { ok: true, bet };
  }

  public getBet(betId: string): SportsbookBet | undefined {
    return this.bets.get(betId);
  }
}
