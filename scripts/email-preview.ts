import { rows } from "../lib/db";
import { local } from "../lib/env";
async function main() {
  if (!local)
    throw Error(
      "Preview is available only with the local development adapter.",
    );
  console.table(
    await rows(
      "select recipient,subject,body from email_outbox order by created_at desc limit 12",
    ),
  );
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
