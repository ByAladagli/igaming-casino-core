import { createHmac, randomUUID } from "node:crypto";
import type { Currency, ProviderCode } from "../types.js";

export interface ProviderGameCatalogItem {
  gameId: string;
  name: string;
  provider: ProviderCode;
  category: "slot" | "live" | "crash";
  rtp: string;
}

export const CATALOG: ProviderGameCatalogItem[] = [
  { gameId: "vs20olympx", name: "Gates of Olympus", provider: "pragmatic", category: "slot", rtp: "96.50%" },
  { gameId: "evo_lightning_roulette", name: "Lightning Roulette", provider: "evolution", category: "live", rtp: "97.30%" },
  { gameId: "bg_aztec_megaways", name: "Aztec Magic MEGAWAYS", provider: "bgaming", category: "slot", rtp: "96.69%" },
  { gameId: "tb_aeromasters", name: "AeroMasters", provider: "turbogames", category: "crash", rtp: "96.00%" },
  { gameId: "hb_saharas_riches", name: "Sahara's Riches", provider: "habanero", category: "slot", rtp: "96.71%" },
  { gameId: "sp_aviator", name: "Aviator", provider: "spribe", category: "crash", rtp: "97.00%" },
];

export interface LaunchSession {
  sessionToken: string;
  playerId: string;
  provider: ProviderCode;
  gameId: string;
  currency: Currency;
  launchUrl: string;
  expiresAt: string;
}

export class GameAggregator {
  private readonly sessions = new Map<string, LaunchSession>();

  public launchGame(params: {
    playerId: string;
    provider: ProviderCode;
    gameId: string;
    currency: Currency;
    lobbyUrl: string;
    signingSecret: string;
  }): LaunchSession {
    const token = `sess_${randomUUID().replace(/-/g, "")}`;
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const sig = createHmac("sha256", params.signingSecret)
      .update(`${token}:${params.playerId}:${params.gameId}:${exp}`)
      .digest("hex");

    const launchUrl = `https://aggregator.example.invalid/launch/${params.provider}/${params.gameId}?token=${token}&currency=${params.currency}&exp=${exp}&sig=${sig}&lobby=${encodeURIComponent(params.lobbyUrl)}`;

    const session: LaunchSession = {
      sessionToken: token,
      playerId: params.playerId,
      provider: params.provider,
      gameId: params.gameId,
      currency: params.currency,
      launchUrl,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
    this.sessions.set(token, session);
    return session;
  }

  public getSession(token: string): LaunchSession | undefined {
    return this.sessions.get(token);
  }
}
