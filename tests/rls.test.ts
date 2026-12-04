import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("Supabase policies isolate customer rows and restrict privileged records", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`create schema auth; create schema storage; create role anon; create role authenticated;
 create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);`);
    for (const f of ["001_schema.sql", "002_supabase.sql", "003_defaults.sql"])
      await pg.exec(await readFile("supabase/migrations/" + f, "utf8"));
    const a = "00000000-1111-4111-8111-000000000001",
      b = "00000000-1111-4111-8111-000000000002";
    for (const id of [a, b]) {
      await pg.query("insert into auth.users values($1)", [id]);
      await pg.query("insert into profiles(id,email) values($1,$2)", [
        id,
        id + "@example.test",
      ]);
      await pg.query(
        "insert into addresses(user_id,label,address) values($1,'home','{}')",
        [id],
      );
    }
    await pg.exec("set role authenticated");
    await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [a]);
    assert.deepEqual((await pg.query("select id from profiles")).rows, [
      { id: a },
    ]);
    assert.deepEqual((await pg.query("select user_id from addresses")).rows, [
      { user_id: a },
    ]);
    await assert.rejects(
      pg.query("select * from user_roles"),
      /permission denied/,
    );
    await assert.rejects(
      pg.query("update profiles set name='Unapproved' where id=$1", [b]),
      /permission denied/,
    );
    await pg.exec("reset role; set role anon");
    await assert.rejects(pg.query("select * from orders"), /permission denied/);
  } finally {
    await pg.close();
  }
});
