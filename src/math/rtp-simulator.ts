import { randomInt } from "node:crypto";

export interface SimulationResult {
  spins: number;
  betPerSpinCents: number;
  totalWageredCents: number;
  totalWonCents: number;
  observedRtpPercent: number;
  hitFrequencyPercent: number;
  maxMultiplier: number;
}

const PAYTABLE_WEIGHTS: { weight: number; multiplier: number }[] = [
  { weight: 740, multiplier: 0 },
  { weight: 150, multiplier: 1.5 },
  { weight: 65, multiplier: 3.0 },
  { weight: 30, multiplier: 6.0 },
  { weight: 12, multiplier: 15.0 },
  { weight: 3, multiplier: 40.0 },
];

const TOTAL_WEIGHT = PAYTABLE_WEIGHTS.reduce((s, p) => s + p.weight, 0);

function drawMultiplier(): number {
  let roll = randomInt(0, TOTAL_WEIGHT);
  for (const row of PAYTABLE_WEIGHTS) {
    if (roll < row.weight) return row.multiplier;
    roll -= row.weight;
  }
  return 0;
}

export function simulateSlotSpins(spins = 10_000, betPerSpinCents = 100): SimulationResult {
  if (!Number.isInteger(spins) || spins < 100 || spins > 500_000) {
    throw new Error("spins must be an integer between 100 and 500000");
  }
  if (!Number.isInteger(betPerSpinCents) || betPerSpinCents <= 0) {
    throw new Error("betPerSpinCents must be a positive integer");
  }

  let totalWonCents = 0;
  let hits = 0;
  let maxMultiplier = 0;

  for (let i = 0; i < spins; i++) {
    const mult = drawMultiplier();
    if (mult > 0) {
      hits += 1;
      totalWonCents += Math.round(betPerSpinCents * mult);
      if (mult > maxMultiplier) maxMultiplier = mult;
    }
  }

  const totalWageredCents = spins * betPerSpinCents;
  return {
    spins,
    betPerSpinCents,
    totalWageredCents,
    totalWonCents,
    observedRtpPercent: Number(((totalWonCents / totalWageredCents) * 100).toFixed(2)),
    hitFrequencyPercent: Number(((hits / spins) * 100).toFixed(2)),
    maxMultiplier,
  };
}
