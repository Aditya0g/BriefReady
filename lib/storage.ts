import { createSeedBriefs } from "./seed";
import type {
  AppSettings,
  Brief,
  LocalAccount,
  UserRole,
  UserSession,
} from "./types";

const KEYS = {
  briefs: "briefready_briefs",
  seeded: "briefready_seeded_v1",
  session: "briefready_session",
  users: "briefready_users",
  settings: "briefready_settings",
  privacyDismissed: "briefready_privacy_dismissed",
} as const;

function canUseStorage(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

function safeRead<T>(key: string, fallback: T): T {
  if (!canUseStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

// --- Briefs CRUD ---

export function ensureSeeded(): Brief[] {
  if (!canUseStorage()) return [];
  const seeded = window.localStorage.getItem(KEYS.seeded);
  const existing = safeRead<Brief[]>(KEYS.briefs, []);
  if (!seeded) {
    const seeds = createSeedBriefs();
    safeWrite(KEYS.briefs, seeds);
    window.localStorage.setItem(KEYS.seeded, "1");
    return seeds;
  }
  return existing;
}

export function loadBriefs(): Brief[] {
  return ensureSeeded().sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

/**
 * Reads a brief directly without implicitly seeding on arbitrary invalid IDs.
 * Only seeds if storage has never been initialized AND the ID is a built-in seed brief.
 */
export function loadBriefById(id: string): Brief | null {
  if (!canUseStorage()) return null;
  const seeded = window.localStorage.getItem(KEYS.seeded);
  if (!seeded && id.startsWith("seed-")) {
    return ensureSeeded().find((b) => b.id === id) ?? null;
  }
  const existing = safeRead<Brief[]>(KEYS.briefs, []);
  return existing.find((b) => b.id === id) ?? null;
}

export function saveBrief(brief: Brief): Brief {
  const briefs = ensureSeeded();
  const updated: Brief = { ...brief, updatedAt: new Date().toISOString() };
  const idx = briefs.findIndex((b) => b.id === brief.id);
  if (idx >= 0) {
    briefs[idx] = updated;
  } else {
    briefs.unshift(updated);
  }
  safeWrite(KEYS.briefs, briefs);
  return updated;
}

export function saveBriefs(briefs: Brief[]): void {
  safeWrite(KEYS.briefs, briefs);
  if (canUseStorage()) window.localStorage.setItem(KEYS.seeded, "1");
}

export function deleteBrief(id: string): void {
  const briefs = ensureSeeded().filter((b) => b.id !== id);
  safeWrite(KEYS.briefs, briefs);
}

export function restoreDeletedBrief(brief: Brief): void {
  const briefs = ensureSeeded();
  if (!briefs.some((b) => b.id === brief.id)) {
    briefs.unshift(brief);
    safeWrite(KEYS.briefs, briefs);
  }
}

export function clearBriefsKeepSeedFlag(): void {
  safeWrite(KEYS.briefs, []);
}

export function restoreSampleBriefs(): Brief[] {
  const seeds = createSeedBriefs();
  safeWrite(KEYS.briefs, seeds);
  if (canUseStorage()) window.localStorage.setItem(KEYS.seeded, "1");
  return seeds;
}

// --- Session & Local Auth ---

function normalizeSession(raw: UserSession | null): UserSession | null {
  if (!raw) return null;
  return {
    ...raw,
    role: raw.role === "giver" || raw.role === "doer" ? raw.role : "doer",
  };
}

export function loadSession(): UserSession | null {
  return normalizeSession(safeRead<UserSession | null>(KEYS.session, null));
}

export function saveSession(session: UserSession | null): void {
  if (!canUseStorage()) return;
  if (!session) {
    window.localStorage.removeItem(KEYS.session);
  } else {
    safeWrite(KEYS.session, session);
  }
}

export function createGuestSession(role: UserRole = "doer"): UserSession {
  const session: UserSession = {
    id: "guest-local",
    email: "guest@local",
    name: "Guest",
    role,
    isGuest: true,
    signedInAt: new Date().toISOString(),
  };
  saveSession(session);
  return session;
}

export function updateUserRole(role: UserRole): UserSession | null {
  const session = loadSession();
  if (!session) return null;
  const updated: UserSession = { ...session, role };
  saveSession(updated);

  if (!session.isGuest) {
    const users = safeRead<LocalAccount[]>(KEYS.users, []);
    const nextUsers = users.map((u) =>
      u.id === session.id ? { ...u, role } : u
    );
    safeWrite(KEYS.users, nextUsers);
  }
  return updated;
}

export async function hashPassword(password: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(`briefready:${password}`);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let hash = 0;
  const salted = `briefready:${password}`;
  for (let i = 0; i < salted.length; i++) {
    hash = (hash << 5) - hash + salted.charCodeAt(i);
    hash |= 0;
  }
  return `fb-${Math.abs(hash).toString(16)}`;
}

export async function registerLocalAccount(
  email: string,
  password: string,
  name: string,
  role: UserRole = "doer"
): Promise<{ ok: true; session: UserSession } | { ok: false; error: string }> {
  const normalized = email.trim().toLowerCase();
  const users = safeRead<LocalAccount[]>(KEYS.users, []);
  if (users.some((u) => u.email === normalized)) {
    return {
      ok: false,
      error: "An account with this email already exists on this device.",
    };
  }
  const passwordHash = await hashPassword(password);
  const cleanedName = name.trim() || normalized.split("@")[0] || "Member";
  const account: LocalAccount = {
    id: `user-${Date.now().toString(36)}`,
    email: normalized,
    name: cleanedName,
    role,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  safeWrite(KEYS.users, [...users, account]);
  const session: UserSession = {
    id: account.id,
    email: account.email,
    name: account.name,
    role: account.role,
    isGuest: false,
    signedInAt: new Date().toISOString(),
  };
  saveSession(session);
  return { ok: true, session };
}

export async function signInLocalAccount(
  email: string,
  password: string,
  preferredRole?: UserRole
): Promise<{ ok: true; session: UserSession } | { ok: false; error: string }> {
  const normalized = email.trim().toLowerCase();
  const users = safeRead<LocalAccount[]>(KEYS.users, []);
  const found = users.find((u) => u.email === normalized);
  if (!found) {
    return {
      ok: false,
      error:
        "No account found for this email on this browser. Switch to Create Account or continue as Guest.",
    };
  }
  const passwordHash = await hashPassword(password);
  if (found.passwordHash !== passwordHash) {
    return { ok: false, error: "Incorrect password. Please try again." };
  }
  const role: UserRole =
    preferredRole ??
    (found.role === "giver" || found.role === "doer" ? found.role : "doer");
  const session: UserSession = {
    id: found.id,
    email: found.email,
    name: found.name,
    role,
    isGuest: false,
    signedInAt: new Date().toISOString(),
  };
  saveSession(session);
  return { ok: true, session };
}

// --- Settings ---

export function loadSettings(): AppSettings {
  return safeRead<AppSettings>(KEYS.settings, { theme: "system" });
}

export function saveSettings(settings: AppSettings): void {
  safeWrite(KEYS.settings, settings);
}

export function isPrivacyBannerDismissed(): boolean {
  if (!canUseStorage()) return false;
  return window.localStorage.getItem(KEYS.privacyDismissed) === "1";
}

export function dismissPrivacyBanner(): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(KEYS.privacyDismissed, "1");
}

export function deleteAllLocalData(): void {
  if (!canUseStorage()) return;
  Object.values(KEYS).forEach((key) => window.localStorage.removeItem(key));
}
