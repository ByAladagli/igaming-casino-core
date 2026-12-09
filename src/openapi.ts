export function buildOpenApiSpec() {
  return {
    openapi: "3.0.3",
    info: {
      title: "iGaming Casino & Sportsbook Core API",
      version: "1.1.0",
      description:
        "B2B Seamless Wallet, Double-Entry Ledger, Sportsbook Risk Engine & Slot RTP Simulator — https://mehmethilmiozkan.com",
    },
    paths: {
      "/health": { get: { summary: "Health check", responses: { "200": { description: "OK" } } } },
      "/api/v1/catalog": { get: { summary: "Multi-provider game catalog", responses: { "200": { description: "Game list" } } } },
      "/api/v1/wallet/{playerId}": { get: { summary: "Player wallet balance", responses: { "200": { description: "Wallet object" } } } },
      "/api/v1/ledger/{playerId}": { get: { summary: "Player double-entry ledger", responses: { "200": { description: "Ledger entries" } } } },
      "/api/v1/sessions/launch": { post: { summary: "Create signed launch session", responses: { "200": { description: "Launch URL & token" } } } },
      "/api/v1/callbacks/seamless": { post: { summary: "HMAC-SHA256 verified bet/win/rollback webhook", responses: { "200": { description: "Updated balance" } } } },
      "/api/v1/sportsbook/bets": { post: { summary: "Place sportsbook betslip with risk checks", responses: { "200": { description: "Bet placed" } } } },
      "/api/v1/sportsbook/settle": { post: { summary: "Settle sportsbook betslip", responses: { "200": { description: "Bet settled" } } } },
      "/api/v1/math/simulate": { post: { summary: "Run Monte Carlo slot RTP simulation", responses: { "200": { description: "Simulation metrics" } } } },
    },
  };
}
