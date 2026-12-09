export type Currency = "TRY" | "USD" | "EUR";

export type ProviderCode =
  | "pragmatic"
  | "evolution"
  | "bgaming"
  | "turbogames"
  | "habanero"
  | "spribe";

export type LedgerEntryType = "DEPOSIT" | "BET" | "WIN" | "ROLLBACK" | "SPORTSBOOK_STAKE" | "SPORTSBOOK_PAYOUT";

export interface LedgerEntry {
  id: string;
  transactionId: string;
  roundId: string;
  playerId: string;
  provider: string;
  type: LedgerEntryType;
  amountCents: number;
  balanceAfterCents: number;
  currency: Currency;
  createdAt: string;
}

export interface SeamlessTransactionRequest {
  transactionId: string;
  roundId: string;
  playerId: string;
  provider: ProviderCode;
  gameId: string;
  action: "balance" | "bet" | "win" | "rollback";
  amountCents: number;
  currency: Currency;
}

export interface SeamlessTransactionResult {
  ok: boolean;
  idempotentReplay: boolean;
  playerId: string;
  balanceCents: number;
  currency: Currency;
  transactionId: string;
  error?: "INSUFFICIENT_FUNDS" | "ROUND_NOT_FOUND" | "INVALID_AMOUNT" | "ALREADY_ROLLED_BACK";
}

export interface OddsSelection {
  matchId: string;
  market: string;
  selection: string;
  odds: number;
  suspended: boolean;
}

export interface SportsbookBet {
  betId: string;
  playerId: string;
  stakeCents: number;
  potentialPayoutCents: number;
  combinedOdds: number;
  currency: Currency;
  selections: OddsSelection[];
  status: "OPEN" | "WON" | "LOST" | "VOID";
  createdAt: string;
  settledAt?: string;
}
