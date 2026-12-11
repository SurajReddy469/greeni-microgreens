import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { env, local, validateConfig } from "./env";
export type Row = Record<string, unknown>;
export interface Store {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}
interface Database extends Store {
  transaction<T>(fn: (tx: Store) => Promise<T>): Promise<T>;
}
const globalDB = globalThis as typeof globalThis & {
  greeniDB?: Promise<Database>;
};
async function open(): Promise<Database> {
  validateConfig();
  if (!local) {
    const pg = postgres(env.DATABASE_URL!, {
      ssl: "require",
      prepare: false,
      max: 3,
      idle_timeout: 15,
    });
    const wrap = (client: Pick<typeof pg, "unsafe">): Store => ({
      query: async <T extends Row>(s: string, p: unknown[] = []) =>
        Array.from(await client.unsafe(s, p as never[])) as unknown as T[],
    });
    return {
      ...wrap(pg),
      transaction: async <T>(fn: (tx: Store) => Promise<T>) =>
        (await pg.begin((tx) => fn(wrap(tx)))) as T,
    };
  }
  const dir = path.resolve(
    process.env.GREENI_DATA_DIR || (process.env.VERCEL ? "/tmp/.greeni" : ".greeni"),
  );
  await mkdir(dir, { recursive: true });
  const pg = new PGlite(dir);
  await pg.waitReady;
  const exists = await pg.query<{ t: string | null }>(
    "select to_regclass('public.products')::text t",
  );
  if (!exists.rows[0].t) {
    await pg.transaction(async (t) => {
      for (const f of [
        "supabase/migrations/001_schema.sql",
        "lib/local-auth.sql",
        "supabase/seed.sql",
      ])
        await t.exec(await readFile(path.join(process.cwd(), f), "utf8"));
    });
  }
  await pg.exec(
    await readFile(
      path.join(process.cwd(), "supabase/migrations/003_defaults.sql"),
      "utf8",
    ),
  );
  const wrap = (client: Pick<PGlite, "query">): Store => ({
    query: async <T extends Row>(s: string, p: unknown[] = []) =>
      (await client.query<T>(s, p)).rows,
  });
  return {
    ...wrap(pg),
    transaction: (fn) => pg.transaction((tx) => fn(wrap(tx))),
  };
}
export function db() {
  return (globalDB.greeniDB ??= open().catch((e) => {
    delete globalDB.greeniDB;
    throw e;
  }));
}
export async function rows<T extends Row = Row>(s: string, p: unknown[] = []) {
  return (await db()).query<T>(s, p);
}
export async function one<T extends Row = Row>(s: string, p: unknown[] = []) {
  return (await rows<T>(s, p))[0];
}
