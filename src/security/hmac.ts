import { createHmac, timingSafeEqual } from "node:crypto";

export function signPayload(payload: string, secret: string, timestampSec: number): string {
  return createHmac("sha256", secret)
    .update(`${timestampSec}.${payload}`)
    .digest("hex");
}

export function verifyHmacSignature(params: {
  payload: string;
  signature: string | undefined;
  timestampHeader: string | undefined;
  secret: string;
  maxSkewSeconds?: number;
  nowMs?: number;
}): { ok: boolean; reason?: "MISSING_HEADERS" | "EXPIRED_TIMESTAMP" | "INVALID_SIGNATURE" } {
  const { payload, signature, timestampHeader, secret, maxSkewSeconds = 300, nowMs = Date.now() } = params;

  if (!signature || !timestampHeader) {
    return { ok: false, reason: "MISSING_HEADERS" };
  }

  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(nowMs / 1000) - ts) > maxSkewSeconds) {
    return { ok: false, reason: "EXPIRED_TIMESTAMP" };
  }

  const expected = signPayload(payload, secret, ts);
  const sigBuf = Buffer.from(signature.trim(), "utf8");
  const expBuf = Buffer.from(expected, "utf8");

  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return { ok: false, reason: "INVALID_SIGNATURE" };
  }

  return { ok: true };
}
