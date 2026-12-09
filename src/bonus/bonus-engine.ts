import { randomUUID } from "node:crypto";

export interface BonusGrant {
  bonusId: string;
  playerId: string;
  amountCents: number;
  rolloverMultiplier: number;
  requiredTurnoverCents: number;
  wageredCents: number;
  status: "ACTIVE" | "COMPLETED" | "FORFEITED";
  createdAt: string;
}

export class BonusWageringEngine {
  private readonly bonuses = new Map<string, BonusGrant>();

  public grantBonus(playerId: string, amountCents: number, rolloverMultiplier = 10): BonusGrant {
    if (!Number.isInteger(amountCents) || amountCents <= 0 || rolloverMultiplier <= 0) {
      throw new Error("Invalid bonus amount or rollover multiplier");
    }
    const grant: BonusGrant = {
      bonusId: `bon_${randomUUID().slice(0, 10)}`,
      playerId,
      amountCents,
      rolloverMultiplier,
      requiredTurnoverCents: amountCents * rolloverMultiplier,
      wageredCents: 0,
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
    };
    this.bonuses.set(grant.bonusId, grant);
    return grant;
  }

  public recordWager(playerId: string, stakeCents: number): BonusGrant[] {
    if (!Number.isInteger(stakeCents) || stakeCents <= 0) return [];
    const updated: BonusGrant[] = [];
    for (const b of this.bonuses.values()) {
      if (b.playerId === playerId && b.status === "ACTIVE") {
        b.wageredCents = Math.min(b.requiredTurnoverCents, b.wageredCents + stakeCents);
        if (b.wageredCents >= b.requiredTurnoverCents) {
          b.status = "COMPLETED";
        }
        updated.push({ ...b });
      }
    }
    return updated;
  }

  public getPlayerBonuses(playerId: string): BonusGrant[] {
    return [...this.bonuses.values()].filter((b) => b.playerId === playerId);
  }
}
