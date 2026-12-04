import { spawn } from "node:child_process";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
const dir = await mkdtemp(path.resolve(".greeni-e2e-db-"));
const fixtureDir = path.resolve(".greeni-e2e-fixtures");
await mkdir(fixtureDir, { recursive: true, mode: 0o700 });
const env = {
  ...process.env,
  GREENI_MODE: "development",
  GREENI_DATA_DIR: dir,
  DATABASE_URL: "",
  NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3179",
  NEXT_PUBLIC_RAZORPAY_KEY_ID: "",
  RAZORPAY_KEY_SECRET: "",
  RAZORPAY_WEBHOOK_SECRET: "",
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
  VERCEL: "",
  E2E_PASSWORD: randomBytes(20).toString("hex"),
};
await writeFile(
  path.join(fixtureDir, "user.json"),
  JSON.stringify({ password: env.E2E_PASSWORD }),
  { mode: 0o600 },
);
const seed = spawn(
  process.execPath,
  ["--import", "tsx", "scripts/e2e-users.ts"],
  { env, stdio: "inherit" },
);
if ((await new Promise((r) => seed.on("exit", r))) !== 0)
  throw Error("E2E fixture setup failed.");
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3179",
  ],
  { env, stdio: "inherit" },
);
for (const sig of ["SIGINT", "SIGTERM"])
  process.once(sig, () => server.kill(sig));
const code = await new Promise((r) => server.once("exit", r));
await rm(dir, { recursive: true, force: true });
await rm(fixtureDir, { recursive: true, force: true });
process.exitCode = code ?? 0;
