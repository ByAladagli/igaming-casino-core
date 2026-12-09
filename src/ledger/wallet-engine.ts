import { randomUUID } from "node:crypto";
import { loadJsonSnapshot, saveJsonSnapshotAtomic } from "../storage/snapshot-store.js";
import type {
  Currency,
  LedgerEntry,
  LedgerEntryType,
  SeamlessTransactionRequest,
  SeamlessTransactionResult,
} from "../types.js";

interface PlayerWallet {
  playerId: string;
  currency: Currency;
  balanceCents: number;
}

interface PersistedLedgerState {
  wallets: [string, PlayerWallet][];
  entries: LedgerEntry[];
  processedTx: [string, SeamlessTransactionResult][];
  roundBets: [string, { playerId: string; amountCents: number; rolledBack: boolean }][];
}

export class WalletLedgerEngine {
  private readonly wallets = new Map<string, PlayerWallet>();
  private readonly entries: LedgerEntry[] = [];
  private readonly processedTx = new Map<string, SeamlessTransactionResult>();
  private readonly roundBets = new Map<string, { playerId: string; amountCents: number; rolledBack: boolean }>();

  constructor(private readonly snapshotPath?: string) {
    if (snapshotPath) {
      const saved = loadJsonSnapshot<PersistedLedgerState>(snapshotPath);
      if (saved) {
        for (const [k, v] of saved.wallets ?? []) this.wallets.set(k, v);
        for (const e of saved.entries ?? []) this.entries.push(e);
        for (const [k, v] of saved.processedTx ?? []) this.processedTx.set(k, v);
        for (const [k, v] of saved.roundBets ?? []) this.roundBets.set(k, v);
      }
    }
  }

  private persist(): void {
    if (!this.snapshotPath) return;
    saveJsonSnapshotAtomic(this.snapshotPath, {
      wallets: [...this.wallets.entries()],
      entries: this.entries,
      processedTx: [...this.processedTx.entries()],
      roundBets: [...this.roundBets.entries()],
    } satisfies PersistedLedgerState);
  }

  public ensureWallet(playerId: string, currency: Currency = "TRY", initialCents = 0): PlayerWallet {
    const existing = this.wallets.get(playerId);
    if (existing) return existing;
    const wallet: PlayerWallet = { playerId, currency, balanceCents: initialCents };
    this.wallets.set(playerId, wallet);
    if (initialCents > 0) {
      this.recordEntry({
        transactionId: `init_${playerId}_${randomUUID().slice(0, 8)}`,
        roundId: "deposit",
        playerId,
        provider: "system",
        type: "DEPOSIT",
        amountCents: initialCents,
        balanceAfterCents: initialCents,
        currency,
      });
    }
    return wallet;
  }

  public getBalance(playerId: string): PlayerWallet {
    return this.ensureWallet(playerId);
  }

  public getLedger(playerId: string): LedgerEntry[] {
    return this.entries.filter((e) => e.playerId === playerId);
  }

  public debitCustom(
    playerId: string,
    amountCents: number,
    transactionId: string,
    roundId: string,
    type: LedgerEntryType,
    provider: string,
  ): { ok: boolean; balanceCents: number; error?: "INSUFFICIENT_FUNDS" | "INVALID_AMOUNT" } {
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      return { ok: false, balanceCents: this.ensureWallet(playerId).balanceCents, error: "INVALID_AMOUNT" };
    }
    const wallet = this.ensureWallet(playerId);
    if (wallet.balanceCents < amountCents) {
      return { ok: false, balanceCents: wallet.balanceCents, error: "INSUFFICIENT_FUNDS" };
    }
    wallet.balanceCents -= amountCents;
    this.recordEntry({
      transactionId,
      roundId,
      playerId,
      provider,
      type,
      amountCents: -amountCents,
      balanceAfterCents: wallet.balanceCents,
      currency: wallet.currency,
    });
    return { ok: true, balanceCents: wallet.balanceCents };
  }

  public creditCustom(
    playerId: string,
    amountCents: number,
    transactionId: string,
    roundId: string,
    type: LedgerEntryType,
    provider: string,
  ): { ok: boolean; balanceCents: number } {
    const wallet = this.ensureWallet(playerId);
    if (!Number.isInteger(amountCents) || amountCents < 0) {
      return { ok: false, balanceCents: wallet.balanceCents };
    }
    wallet.balanceCents += amountCents;
    this.recordEntry({
      transactionId,
      roundId,
      playerId,
      provider,
      type,
      amountCents,
      balanceAfterCents: wallet.balanceCents,
      currency: wallet.currency,
    });
    return { ok: true, balanceCents: wallet.balanceCents };
  }

  public processSeamless(req: SeamlessTransactionRequest): SeamlessTransactionResult {
    const wallet = this.ensureWallet(req.playerId, req.currency);

    if (req.action === "balance") {
      return {
        ok: true,
        idempotentReplay: false,
        playerId: wallet.playerId,
        balanceCents: wallet.balanceCents,
        currency: wallet.currency,
        transactionId: req.transactionId,
      };
    }

    const cached = this.processedTx.get(req.transactionId);
    if (cached) {
      return { ...cached, idempotentReplay: true, balanceCents: wallet.balanceCents };
    }

    if (!Number.isInteger(req.amountCents) || req.amountCents < 0 || (req.action === "bet" && req.amountCents === 0)) {
      const fail: SeamlessTransactionResult = {
        ok: false,
        idempotentReplay: false,
        playerId: wallet.playerId,
        balanceCents: wallet.balanceCents,
        currency: wallet.currency,
        transactionId: req.transactionId,
        error: "INVALID_AMOUNT",
      };
      return fail;
    }

    if (req.action === "bet") {
      if (wallet.balanceCents < req.amountCents) {
        const fail: SeamlessTransactionResult = {
          ok: false,
          idempotentReplay: false,
          playerId: wallet.playerId,
          balanceCents: wallet.balanceCents,
          currency: wallet.currency,
          transactionId: req.transactionId,
          error: "INSUFFICIENT_FUNDS",
        };
        this.processedTx.set(req.transactionId, fail);
        return fail;
      }

      wallet.balanceCents -= req.amountCents;
      this.roundBets.set(req.roundId, { playerId: req.playerId, amountCents: req.amountCents, rolledBack: false });
      this.recordEntry({
        transactionId: req.transactionId,
        roundId: req.roundId,
        playerId: req.playerId,
        provider: req.provider,
        type: "BET",
        amountCents: -req.amountCents,
        balanceAfterCents: wallet.balanceCents,
        currency: wallet.currency,
      });

      const okRes: SeamlessTransactionResult = {
        ok: true,
        idempotentReplay: false,
        playerId: wallet.playerId,
        balanceCents: wallet.balanceCents,
        currency: wallet.currency,
        transactionId: req.transactionId,
      };
      this.processedTx.set(req.transactionId, okRes);
      return okRes;
    }

    if (req.action === "win") {
      wallet.balanceCents += req.amountCents;
      this.recordEntry({
        transactionId: req.transactionId,
        roundId: req.roundId,
        playerId: req.playerId,
        provider: req.provider,
        type: "WIN",
        amountCents: req.amountCents,
        balanceAfterCents: wallet.balanceCents,
        currency: wallet.currency,
      });
      const okRes: SeamlessTransactionResult = {
        ok: true,
        idempotentReplay: false,
        playerId: wallet.playerId,
        balanceCents: wallet.balanceCents,
        currency: wallet.currency,
        transactionId: req.transactionId,
      };
      this.processedTx.set(req.transactionId, okRes);
      return okRes;
    }

    // rollback
    const round = this.roundBets.get(req.roundId);
    if (!round || round.playerId !== req.playerId) {
      const fail: SeamlessTransactionResult = {
        ok: false,
        idempotentReplay: false,
        playerId: wallet.playerId,
        balanceCents: wallet.balanceCents,
        currency: wallet.currency,
        transactionId: req.transactionId,
        error: "ROUND_NOT_FOUND",
      };
      this.processedTx.set(req.transactionId, fail);
      return fail;
    }

    if (round.rolledBack) {
      const fail: SeamlessTransactionResult = {
        ok: false,
        idempotentReplay: false,
        playerId: wallet.playerId,
        balanceCents: wallet.balanceCents,
        currency: wallet.currency,
        transactionId: req.transactionId,
        error: "ALREADY_ROLLED_BACK",
      };
      this.processedTx.set(req.transactionId, fail);
      return fail;
    }

    round.rolledBack = true;
    wallet.balanceCents += round.amountCents;
    this.recordEntry({
      transactionId: req.transactionId,
      roundId: req.roundId,
      playerId: req.playerId,
      provider: req.provider,
      type: "ROLLBACK",
      amountCents: round.amountCents,
      balanceAfterCents: wallet.balanceCents,
      currency: wallet.currency,
    });

    const okRes: SeamlessTransactionResult = {
      ok: true,
      idempotentReplay: false,
      playerId: wallet.playerId,
      balanceCents: wallet.balanceCents,
      currency: wallet.currency,
      transactionId: req.transactionId,
    };
    this.processedTx.set(req.transactionId, okRes);
    return okRes;
  }

  private recordEntry(entry: Omit<LedgerEntry, "id" | "createdAt">): void {
    this.entries.push({
      ...entry,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    });
    this.persist();
  }
}
