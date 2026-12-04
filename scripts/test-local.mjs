import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
const dir = await mkdtemp(path.resolve(".greeni-tests-"));
try {
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--test",
      "--test-force-exit",
      "tests/commerce.test.ts",
      "tests/rls.test.ts",
      "tests/gateway.test.ts",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        DATABASE_URL: "",
        GREENI_MODE: "development",
        GREENI_DATA_DIR: dir,
        NEXT_PUBLIC_RAZORPAY_KEY_ID: "",
        RAZORPAY_KEY_SECRET: "",
        RAZORPAY_WEBHOOK_SECRET: "",
        RESEND_API_KEY: "",
        EMAIL_FROM: "",
        VERCEL: "",
      },
    },
  );
  const code = await new Promise((resolve) => child.once("exit", resolve));
  process.exitCode = code ?? 1;
} finally {
  await rm(dir, { recursive: true, force: true });
}
