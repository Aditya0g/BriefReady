import { Pool, type PoolClient } from "pg";
import type {
  Brief,
  ConversationThread,
  MarketplaceOrder,
  SharePayload,
} from "./types";
import type { ServerUserRecord } from "./serverDb";

export interface PersistedDbState {
  revision: number;
  users: ServerUserRecord[];
  briefs: Brief[];
  orders: MarketplaceOrder[];
  threads: ConversationThread[];
  shares: Record<string, SharePayload>;
}

const globalForPg = globalThis as unknown as {
  __briefReadyPgPool?: Pool;
  __briefReadyPgUrl?: string;
  __briefReadyPgSchemaReady?: Promise<void>;
};

export function getPostgresUrl(): string | null {
  const candidates = [
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.DATABASE_URL,
    process.env.STORAGE_POSTGRES_URL,
    process.env.STORAGE_POSTGRES_PRISMA_URL,
    process.env.STORAGE_POSTGRES_URL_NON_POOLING,
  ];
  for (const val of candidates) {
    const trimmed = val?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

export function isPostgresConfigured(): boolean {
  return Boolean(getPostgresUrl());
}

function normalizePostgresUrl(rawUrl: string): {
  connectionString: string;
  isLocalhost: boolean;
} {
  try {
    const parsed = new URL(rawUrl);
    // Strip sslmode and supa params so node-postgres uses our explicit ssl config
    // cleanly with Supabase Supavisor connection poolers.
    parsed.searchParams.delete("sslmode");
    parsed.searchParams.delete("supa");
    const host = parsed.hostname.toLowerCase();
    const isLocalhost = host === "localhost" || host === "127.0.0.1" || host === "::1";
    return {
      connectionString: parsed.toString(),
      isLocalhost,
    };
  } catch {
    const isLocalhost =
      rawUrl.includes("localhost") || rawUrl.includes("127.0.0.1");
    return { connectionString: rawUrl, isLocalhost };
  }
}

function getPool(): Pool {
  const rawUrl = getPostgresUrl();
  if (!rawUrl) {
    throw new Error("Postgres connection URL is not configured.");
  }
  if (globalForPg.__briefReadyPgPool && globalForPg.__briefReadyPgUrl === rawUrl) {
    return globalForPg.__briefReadyPgPool;
  }
  const { connectionString, isLocalhost } = normalizePostgresUrl(rawUrl);
  const pool = new Pool({
    connectionString,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  globalForPg.__briefReadyPgPool = pool;
  globalForPg.__briefReadyPgUrl = rawUrl;
  globalForPg.__briefReadyPgSchemaReady = undefined;
  return pool;
}

export async function ensurePgSchema(): Promise<void> {
  if (globalForPg.__briefReadyPgSchemaReady) {
    return globalForPg.__briefReadyPgSchemaReady;
  }
  const pool = getPool();
  const promise = (async () => {
    const client = await pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS br_meta (
          key TEXT PRIMARY KEY,
          value BIGINT NOT NULL
        );
        INSERT INTO br_meta (key, value)
          VALUES ('revision', 1)
          ON CONFLICT (key) DO NOTHING;

        CREATE TABLE IF NOT EXISTS br_users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS br_briefs (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS br_orders (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS br_threads (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS br_shares (
          code TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    } finally {
      client.release();
    }
  })().catch((err) => {
    // Clear cached promise so transient connection issues can retry on next request
    globalForPg.__briefReadyPgSchemaReady = undefined;
    throw err;
  });

  globalForPg.__briefReadyPgSchemaReady = promise;
  return promise;
}

export async function pgGetRevision(): Promise<number> {
  await ensurePgSchema();
  const res = await getPool().query<{ value: string }>(
    "SELECT value FROM br_meta WHERE key = 'revision'"
  );
  const raw = res.rows[0]?.value;
  const parsed = raw ? Number(raw) : 1;
  return Number.isFinite(parsed) ? parsed : 1;
}

export async function pgGetUserById(id: string): Promise<ServerUserRecord | null> {
  await ensurePgSchema();
  const res = await getPool().query<{ data: ServerUserRecord }>(
    "SELECT data FROM br_users WHERE id = $1 LIMIT 1",
    [id]
  );
  return res.rows[0]?.data ?? null;
}

export async function pgGetUserByEmail(email: string): Promise<ServerUserRecord | null> {
  await ensurePgSchema();
  const res = await getPool().query<{ data: ServerUserRecord }>(
    "SELECT data FROM br_users WHERE email = $1 LIMIT 1",
    [email.trim().toLowerCase()]
  );
  return res.rows[0]?.data ?? null;
}

export async function pgGetShare(code: string): Promise<SharePayload | null> {
  await ensurePgSchema();
  const res = await getPool().query<{ data: SharePayload }>(
    "SELECT data FROM br_shares WHERE code = $1 LIMIT 1",
    [code]
  );
  return res.rows[0]?.data ?? null;
}

export async function pgSaveShare(
  code: string,
  payload: SharePayload
): Promise<number> {
  await ensurePgSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO br_shares (code, data)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (code) DO UPDATE SET data = EXCLUDED.data`,
      [code, JSON.stringify(payload)]
    );
    const rev = await bumpRevision(client);
    await client.query("COMMIT");
    return rev;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function bumpRevision(client: PoolClient): Promise<number> {
  const res = await client.query<{ value: string }>(
    `INSERT INTO br_meta (key, value) VALUES ('revision', 2)
     ON CONFLICT (key) DO UPDATE SET value = br_meta.value + 1
     RETURNING value`
  );
  const parsed = Number(res.rows[0]?.value ?? 1);
  return Number.isFinite(parsed) ? parsed : 1;
}

export async function pgLoadState(
  createInitialDemoBriefs: () => Brief[]
): Promise<PersistedDbState> {
  await ensurePgSchema();
  const pool = getPool();

  const [revRes, seededRes, usersRes, briefsRes, ordersRes, threadsRes, sharesRes] =
    await Promise.all([
      pool.query<{ value: string }>(
        "SELECT value FROM br_meta WHERE key = 'revision'"
      ),
      pool.query<{ value: string }>(
        "SELECT value FROM br_meta WHERE key = 'seeded_demos'"
      ),
      pool.query<{ data: ServerUserRecord }>(
        "SELECT data FROM br_users ORDER BY updated_at ASC"
      ),
      pool.query<{ data: Brief }>(
        "SELECT data FROM br_briefs ORDER BY updated_at DESC"
      ),
      pool.query<{ data: MarketplaceOrder }>(
        "SELECT data FROM br_orders ORDER BY updated_at DESC"
      ),
      pool.query<{ data: ConversationThread }>(
        "SELECT data FROM br_threads ORDER BY updated_at DESC"
      ),
      pool.query<{ code: string; data: SharePayload }>(
        "SELECT code, data FROM br_shares"
      ),
    ]);

  let briefs = briefsRes.rows.map((r) => r.data);
  const alreadySeeded = seededRes.rows.length > 0;

  if (!alreadySeeded && briefs.length === 0) {
    const demos = createInitialDemoBriefs();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const check = await client.query(
        "SELECT value FROM br_meta WHERE key = 'seeded_demos'"
      );
      if (check.rows.length === 0) {
        for (const demo of demos) {
          await client.query(
            `INSERT INTO br_briefs (id, data, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (id) DO NOTHING`,
            [demo.id, JSON.stringify(demo)]
          );
        }
        await client.query(
          `INSERT INTO br_meta (key, value) VALUES ('seeded_demos', 1)
           ON CONFLICT (key) DO NOTHING`
        );
        briefs = demos;
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  const shares: Record<string, SharePayload> = {};
  for (const row of sharesRes.rows) {
    shares[row.code] = row.data;
  }

  const revision = Number(revRes.rows[0]?.value ?? 1);
  return {
    revision: Number.isFinite(revision) ? revision : 1,
    users: usersRes.rows.map((r) => r.data),
    briefs,
    orders: ordersRes.rows.map((r) => r.data),
    threads: threadsRes.rows.map((r) => r.data),
    shares,
  };
}

function diffById<T>(
  beforeList: T[],
  afterList: T[],
  getId: (item: T) => string
): { upserts: Array<{ id: string; item: T; json: string }>; deletes: string[] } {
  const beforeMap = new Map<string, string>();
  for (const item of beforeList) {
    beforeMap.set(getId(item), JSON.stringify(item));
  }
  const afterIds = new Set<string>();
  const upserts: Array<{ id: string; item: T; json: string }> = [];

  for (const item of afterList) {
    const id = getId(item);
    afterIds.add(id);
    const json = JSON.stringify(item);
    if (beforeMap.get(id) !== json) {
      upserts.push({ id, item, json });
    }
  }

  const deletes: string[] = [];
  for (const id of beforeMap.keys()) {
    if (!afterIds.has(id)) {
      deletes.push(id);
    }
  }

  return { upserts, deletes };
}

export async function pgCommitStateDiff(
  before: PersistedDbState,
  after: PersistedDbState
): Promise<number> {
  const userDiff = diffById(before.users, after.users, (u) => u.id);
  const briefDiff = diffById(before.briefs, after.briefs, (b) => b.id);
  const orderDiff = diffById(before.orders, after.orders, (o) => o.id);
  const threadDiff = diffById(before.threads, after.threads, (t) => t.id);

  const shareUpserts: Array<{ code: string; json: string }> = [];
  const shareDeletes: string[] = [];
  for (const [code, payload] of Object.entries(after.shares)) {
    const json = JSON.stringify(payload);
    const prev = before.shares[code];
    if (!prev || JSON.stringify(prev) !== json) {
      shareUpserts.push({ code, json });
    }
  }
  for (const code of Object.keys(before.shares)) {
    if (!(code in after.shares)) {
      shareDeletes.push(code);
    }
  }

  const hasChanges =
    userDiff.upserts.length > 0 ||
    userDiff.deletes.length > 0 ||
    briefDiff.upserts.length > 0 ||
    briefDiff.deletes.length > 0 ||
    orderDiff.upserts.length > 0 ||
    orderDiff.deletes.length > 0 ||
    threadDiff.upserts.length > 0 ||
    threadDiff.deletes.length > 0 ||
    shareUpserts.length > 0 ||
    shareDeletes.length > 0;

  if (!hasChanges) {
    return after.revision;
  }

  await ensurePgSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");

    for (const u of userDiff.upserts) {
      await client.query(
        `INSERT INTO br_users (id, email, data, updated_at)
         VALUES ($1, $2, $3::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, data = EXCLUDED.data, updated_at = NOW()`,
        [u.id, u.item.email.trim().toLowerCase(), u.json]
      );
    }
    for (const id of userDiff.deletes) {
      await client.query("DELETE FROM br_users WHERE id = $1", [id]);
    }

    for (const b of briefDiff.upserts) {
      await client.query(
        `INSERT INTO br_briefs (id, data, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        [b.id, b.json]
      );
    }
    for (const id of briefDiff.deletes) {
      await client.query("DELETE FROM br_briefs WHERE id = $1", [id]);
    }

    for (const o of orderDiff.upserts) {
      await client.query(
        `INSERT INTO br_orders (id, data, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        [o.id, o.json]
      );
    }
    for (const id of orderDiff.deletes) {
      await client.query("DELETE FROM br_orders WHERE id = $1", [id]);
    }

    for (const t of threadDiff.upserts) {
      await client.query(
        `INSERT INTO br_threads (id, data, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        [t.id, t.json]
      );
    }
    for (const id of threadDiff.deletes) {
      await client.query("DELETE FROM br_threads WHERE id = $1", [id]);
    }

    for (const s of shareUpserts) {
      await client.query(
        `INSERT INTO br_shares (code, data)
         VALUES ($1, $2::jsonb)
         ON CONFLICT (code) DO UPDATE SET data = EXCLUDED.data`,
        [s.code, s.json]
      );
    }
    for (const code of shareDeletes) {
      await client.query("DELETE FROM br_shares WHERE code = $1", [code]);
    }

    const rev = await bumpRevision(client);
    await client.query("COMMIT");
    return rev;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
