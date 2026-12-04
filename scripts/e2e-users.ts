import { authAction } from "../lib/auth";
import { one, rows } from "../lib/db";
async function main() {
  if (
    !process.env.E2E_PASSWORD ||
    process.env.DATABASE_URL ||
    !process.env.GREENI_DATA_DIR?.includes(".greeni-e2e-db-")
  )
    throw Error("An isolated E2E database is required.");
  for (const name of ["buyer", "admin"]) {
    const email = name + "@example.test";
    await authAction("register", {
      email,
      name,
      password: process.env.E2E_PASSWORD,
    });
    const m = await one<{ body: string }>(
      "select body from email_outbox where recipient=$1 and subject like 'Verify%'",
      [email],
    );
    await authAction("verify", { token: m.body.split("verify=")[1] });
    if (name === "admin")
      await rows(
        "insert into user_roles(user_id,role) select id,'admin' from profiles where email=$1",
        [email],
      );
  }
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
