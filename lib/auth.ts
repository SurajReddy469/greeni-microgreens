import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import {
  randomBytes,
  createHash,
  scrypt as hashPassword,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { db, one, rows } from "./db";
import { env, local } from "./env";
import { queueMail } from "./mail";
import { insist } from "./validation";
import type { User } from "./types";
const scrypt = promisify(hashPassword);
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export async function supa() {
  const jar = await cookies();
  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL!,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll(v) {
          try {
            for (const c of v) jar.set(c.name, c.value, c.options);
          } catch {
            /* Server Components cannot refresh cookies. The next mutation refreshes the session. */
          }
        },
      },
    },
  );
}
async function profile(id: string) {
  return one<User>(
    "select p.id,p.email,p.name,exists(select 1 from user_roles r where r.user_id=p.id and role='admin') admin from profiles p where p.id=$1",
    [id],
  );
}
export async function currentUser(): Promise<User | null> {
  if (local) {
    const key = (await cookies()).get("greeni_session")?.value;
    if (!key) return null;
    const s = await one<{ user_id: string }>(
      "select user_id from dev_sessions where token_hash=$1 and expires_at>now()",
      [digest(key)],
    );
    return s ? await profile(s.user_id) : null;
  }
  const { data } = await (await supa()).auth.getUser();
  if (!data.user?.email || !data.user.email_confirmed_at) return null;
  const known = await profile(data.user.id);
  if (known && known.email === data.user.email.toLowerCase()) return known;
  const email = data.user.email.toLowerCase();
  await (
    await db()
  ).transaction(async (t) => {
    const inserted = await t.query(
      "insert into profiles(id,email,name) values($1,$2,$3) on conflict(id) do nothing returning id",
      [
        data.user.id,
        email,
        String(data.user.user_metadata.name || "").slice(0, 180),
      ],
    );
    if (inserted.length)
      await queueMail(
        t,
        email,
        "welcome",
        "Welcome to Greeni Microgreens. You can manage orders, addresses and subscriptions in your account.",
      );
    else
      await t.query("update profiles set email=$1 where id=$2", [
        email,
        data.user.id,
      ]);
  });
  return profile(data.user.id);
}
async function session(id: string) {
  const key = token();
  await rows("insert into dev_sessions values($1,$2,now()+interval '7 days')", [
    digest(key),
    id,
  ]);
  (await cookies()).set("greeni_session", key, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NEXT_PUBLIC_SITE_URL.startsWith("https:"),
    path: "/",
    maxAge: 604800,
  });
}
async function secret(password: string) {
  const salt = randomBytes(16).toString("hex");
  return (
    salt + ":" + ((await scrypt(password, salt, 64)) as Buffer).toString("hex")
  );
}
export async function authAction(
  kind: string,
  input: { email?: string; password?: string; name?: string; token?: string },
) {
  const { email = "", password = "", name = "", token: given = "" } = input;
  const base = env.NEXT_PUBLIC_SITE_URL;
  if (!local) {
    const a = (await supa()).auth;
    const r =
      kind === "register"
        ? await a.signUp({
            email,
            password,
            options: {
              data: { name },
              emailRedirectTo: base + "/auth/callback",
            },
          })
        : kind === "login"
          ? await a.signInWithPassword({ email, password })
          : kind === "forgot-password"
            ? await a.resetPasswordForEmail(email, {
                redirectTo: base + "/auth/callback?flow=recovery",
              })
            : kind === "reset-password"
              ? await a.updateUser({ password })
              : await a.signOut();
    insist(!r.error, r.error?.message || "Authentication failed.", 401);
    return;
  }
  if (kind === "logout") {
    const jar = await cookies();
    const k = jar.get("greeni_session")?.value;
    if (k)
      await rows("delete from dev_sessions where token_hash=$1", [digest(k)]);
    jar.delete("greeni_session");
    return;
  }
  if (kind === "verify" || kind === "reset-password") {
    const pw = kind === "reset-password" ? await secret(password) : null;
    await (
      await db()
    ).transaction(async (t) => {
      const [v] = await t.query<{ user_id: string }>(
        "delete from dev_tokens where token_hash=$1 and purpose=$2 and expires_at>now() returning user_id",
        [digest(given), kind],
      );
      insist(v, "This link has expired. Request a new email.");
      if (pw) {
        await t.query(
          "update dev_credentials set password_hash=$1,verified=true where user_id=$2",
          [pw, v.user_id],
        );
        await t.query("delete from dev_sessions where user_id=$1", [v.user_id]);
      } else
        await t.query(
          "update dev_credentials set verified=true where user_id=$1",
          [v.user_id],
        );
    });
    return;
  }
  const existing = await one<{
    id: string;
    password_hash: string;
    verified: boolean;
  }>(
    "select p.id,c.password_hash,c.verified from profiles p join dev_credentials c on c.user_id=p.id where p.email=$1",
    [email],
  );
  if (kind === "login") {
    const [salt, hash] = (
      existing?.password_hash || "decoy:" + "00".repeat(64)
    ).split(":");
    const check = (await scrypt(password, salt, 64)) as Buffer;
    insist(
      timingSafeEqual(check, Buffer.from(hash, "hex")) && existing,
      "Email or password is incorrect.",
      401,
    );
    insist(existing.verified, "Verify your email before signing in.", 403);
    await session(existing.id);
    return;
  }
  if (
    (kind === "register" && existing) ||
    (kind === "forgot-password" && !existing)
  )
    return;
  const pw = kind === "register" ? await secret(password) : null;
  const k = token();
  const purpose = kind === "register" ? "verify" : "reset-password";
  await (
    await db()
  ).transaction(async (t) => {
    let id = existing?.id;
    if (pw) {
      const [p] = await t.query<{ id: string }>(
        "insert into profiles(email,name) values($1,$2) returning id",
        [email, name],
      );
      id = p.id;
      await t.query(
        "insert into dev_credentials(user_id,password_hash) values($1,$2)",
        [id, pw],
      );
      await queueMail(
        t,
        email,
        "welcome",
        "Welcome to Greeni Microgreens. Verify your email to manage deliveries and subscriptions.",
      );
    }
    await t.query(
      "insert into dev_tokens values($1,$2,$3,now()+interval '30 minutes')",
      [digest(k), id, purpose],
    );
    await queueMail(
      t,
      email,
      purpose === "verify" ? "verify" : "reset",
      base +
        "/" +
        (purpose === "verify" ? "login?verify=" : "reset-password?token=") +
        k,
    );
  });
}
export async function requireUser(admin = false) {
  const u = await currentUser();
  insist(u, "Sign in to continue.", 401);
  insist(!admin || u.admin, "Administrator access required.", 403);
  return u;
}
