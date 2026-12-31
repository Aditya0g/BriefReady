import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { UserRole, UserSession } from "./types";

export const SESSION_COOKIE_NAME = "briefready_token";
const TOKEN_PREFIX = "br_tok";
const CERT_PREFIX = "br_cert";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 days

export interface AccountCertificatePayload {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

/**
 * Deterministic 256-bit HMAC signing key derived from BRIEFREADY_AUTH_SECRET
 * (or the project's Supabase/Postgres secret env var on Vercel+Supabase) so
 * tokens signed on one serverless instance verify on every other instance
 * without relying on a single hardcoded public key in production.
 */
let warnedMissingAuthSecret = false;

function getAuthSecret(): string {
  const raw =
    process.env.BRIEFREADY_AUTH_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.STORAGE_SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_JWT_SECRET?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.STORAGE_POSTGRES_URL?.trim();

  if (!raw) {
    if (process.env.VERCEL_ENV === "production" && !warnedMissingAuthSecret) {
      warnedMissingAuthSecret = true;
      console.warn(
        "[BriefReady Auth] No BRIEFREADY_AUTH_SECRET or Supabase/Postgres secret env var found in production. Set BRIEFREADY_AUTH_SECRET in Vercel Environment Variables."
      );
    }
    return crypto
      .createHash("sha256")
      .update("briefready-auth:briefready-local-dev-hmac-key-v3")
      .digest("hex");
  }

  return crypto.createHash("sha256").update(`briefready-auth:${raw}`).digest("hex");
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

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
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
    if (!timingSafeMatch(sig, hmacSign(payloadB64))) return null;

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

/**
 * Tamper-proof signed backup of a registered user's hashed record (salt + scrypt
 * passwordHash, never plaintext password) so signing back in succeeds even after
 * a cold serverless instance or cleared /tmp database.
 */
export function signAccountCertificate(record: AccountCertificatePayload): string {
  const payloadB64 = toBase64Url(
    JSON.stringify({
      id: record.id,
      email: record.email.trim().toLowerCase(),
      name: record.name,
      role: record.role,
      salt: record.salt,
      passwordHash: record.passwordHash,
      createdAt: record.createdAt,
    })
  );
  return `${CERT_PREFIX}.${payloadB64}.${hmacSign(payloadB64)}`;
}

export function verifyAccountCertificate(
  cert: string | null | undefined
): AccountCertificatePayload | null {
  if (!cert) return null;
  const parts = cert.trim().split(".");
  if (parts.length !== 3 || parts[0] !== CERT_PREFIX) return null;
  const [, payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  try {
    if (!timingSafeMatch(sig, hmacSign(payloadB64))) return null;
    const raw = JSON.parse(
      fromBase64Url(payloadB64).toString("utf-8")
    ) as Partial<AccountCertificatePayload>;
    if (
      !raw ||
      typeof raw.id !== "string" ||
      typeof raw.email !== "string" ||
      typeof raw.name !== "string" ||
      (raw.role !== "giver" && raw.role !== "doer") ||
      typeof raw.salt !== "string" ||
      typeof raw.passwordHash !== "string" ||
      typeof raw.createdAt !== "string"
    ) {
      return null;
    }
    return {
      id: raw.id,
      email: raw.email.trim().toLowerCase(),
      name: raw.name,
      role: raw.role,
      salt: raw.salt,
      passwordHash: raw.passwordHash,
      createdAt: raw.createdAt,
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
