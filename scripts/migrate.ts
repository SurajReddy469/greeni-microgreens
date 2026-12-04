import { readFile, readdir } from "node:fs/promises";
import postgres from "postgres";
import { createHash } from "node:crypto";
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error("DATABASE_URL is required.");
  const sql = postgres(url, { ssl: "require", max: 1, prepare: false });
  try {
    await sql.begin(async (tx) => {
      await tx.unsafe(
        "select pg_advisory_xact_lock(hashtext('greeni-schema'))",
      );
      await tx.unsafe(
        "create table if not exists public.greeni_migrations(name text primary key,checksum text not null,applied_at timestamptz not null default now())",
      );
      await tx.unsafe(
        "alter table public.greeni_migrations enable row level security",
      );
      for (const name of (await readdir("supabase/migrations"))
        .filter((n) => n.endsWith(".sql"))
        .sort()) {
        const contents = await readFile("supabase/migrations/" + name, "utf8"),
          sum = createHash("sha256").update(contents).digest("hex");
        const [old] = await tx.unsafe(
          "select checksum from public.greeni_migrations where name=$1",
          [name],
        );
        if (old) {
          if (old.checksum !== sum)
            throw Error("Applied migration changed: " + name);
          continue;
        }
        await tx.unsafe(contents);
        await tx.unsafe(
          "insert into public.greeni_migrations values($1,$2,now())",
          [name, sum],
        );
      }
      if (process.argv.includes("--demo-seed")) {
        if (process.env.GREENI_MODE === "production")
          throw Error("Demo seed is disabled in production.");
        await tx.unsafe(await readFile("supabase/seed.sql", "utf8"));
      }
    });
    console.log("Migrations applied.");
  } finally {
    await sql.end();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
