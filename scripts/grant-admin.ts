import { local } from "../lib/env";
import { db } from "../lib/db";
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw Error("Pass the email of an existing verified account.");
  const store = await db();
  await store.transaction(async (t) => {
    const [u] = await t.query<{ id: string }>(
      local
        ? "select p.id from profiles p join dev_credentials v on v.user_id=p.id where p.email=$1 and v.verified"
        : "select p.id from profiles p join auth.users u on u.id=p.id where p.email=$1 and u.email_confirmed_at is not null",
      [email],
    );
    if (!u) throw Error("Register, verify and sign in first.");
    await t.query(
      "insert into user_roles(user_id,role) values($1,'admin') on conflict(user_id) do update set role='admin'",
      [u.id],
    );
    await t.query(
      "insert into admin_audit_logs(action,entity,record_id) values('provision via trusted CLI','user_roles',$1)",
      [u.id],
    );
  });
  console.log("Administrator role granted.");
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
