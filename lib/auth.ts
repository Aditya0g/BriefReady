import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NextRequest, NextResponse } from "next/server";
import type { UserSession } from "./types";

export const SESSION_COOKIE_NAME = "briefready_token";
const TOKEN_PREFIX = "br_tok";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

const globalForAuth = globalThis as unknown as {
  __briefReadyAuthSecret?: string;
};

function getDataDir(): string {
  return (
    process.env.BRIEFREADY_DATA_DIR?.trim() ||
    path.join(os.tmpdir(), "briefready-data")
  );
}

function getAuthSecret(): string {
  const envSecret = process.env.BRIEFREADY_AUTH_SECRET?.trim();
  if (envSecret) return envSecret;

  if (globalForAuth.__briefReadyAuthSecret) {
    return globalForAuth.__briefReadyAuthSecret;
  }

  const secretPath = path.join(getDataDir(), "auth.secret");
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ secretPath)) {
      const existing = fs.readFileSync(/*turbopackIgnore: true*/ secretPath, "utf-8").trim();
      if (existing.length >= 32) {
        globalForAuth.__briefReadyAuthSecret = existing;
        return existing;
      }
    }
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    globalForAuth.__briefReadyAuthSecret = generated;
    return generated;
  } catch {
    // Deterministic in-process fallback when filesystem is completely read-only
    const fallback = crypto
      .createHash("sha256")
      .update(`briefready-dev-secret:${os.hostname()}`)
      .digest("hex");
    globalForAuth.__briefReadyAuthSecret = fallback;
    return fallback;
  }
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const full = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  return Buffer.from(full, "base64");
}

function hmacSign(payloadB64: string): string {
  return toBase64Url(
    crypto.createHmac("sha256", getAuthSecret()).update(payloadB64).digest()
  );
}

export function hashPasswordServer(
  password: string,
  salt?: string
): { salt: string; hash: string } {
  const effectiveSalt = salt ?? crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, effectiveSalt, 64).toString("hex");
  return { salt: effectiveSalt, hash: derived };
}

export function verifyPasswordServer(
  password: string,
  salt: string,
  expectedHash: string
): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signSessionToken(session: UserSession): string {
  const payload = {
    id: session.id,
    email: session.email,
    name: session.name,
    role: session.role,
    isGuest: session.isGuest,
    signedInAt: session.signedInAt,
    exp: Date.now() + MAX_AGE_SECONDS * 1000,
  };
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const sig = hmacSign(payloadB64);
  return `${TOKEN_PREFIX}.${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): UserSession | null {
  if (!token) return null;
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) return null;
  const [, payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  try {
    const expectedSig = hmacSign(payloadB64);
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

    const raw = JSON.parse(fromBase64Url(payloadB64).toString("utf-8")) as {
      id?: string;
      email?: string;
      name?: string;
      role?: string;
      isGuest?: boolean;
      signedInAt?: string;
      exp?: number;
    };

    if (!raw || typeof raw.id !== "string" || !raw.id) return null;
    if (typeof raw.exp === "number" && Date.now() > raw.exp) return null;
    if (raw.role !== "giver" && raw.role !== "doer") return null;

    return {
      id: raw.id,
      email: typeof raw.email === "string" ? raw.email : "",
      name: typeof raw.name === "string" ? raw.name : "Member",
      role: raw.role,
      isGuest: Boolean(raw.isGuest),
      signedInAt:
        typeof raw.signedInAt === "string"
          ? raw.signedInAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function getRequestToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export function getRequestUser(request: NextRequest): UserSession | null {
  const token = getRequestToken(request);
  return verifySessionToken(token);
}

export function attachSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
}
