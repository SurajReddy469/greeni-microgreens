import { rows, type Store } from "./db";
import { env } from "./env";
export const subjects = {
  welcome: "Welcome to Greeni",
  order: "Your Greeni order has been received",
  payment: "Payment confirmation",
  status: "Your order has an update",
  delivered: "Your greens have been delivered",
  subscription: "Your subscription is ready",
  renewal: "Your Greeni plan is due for renewal",
  cancel: "Cancellation confirmation",
  enquiry: "We received your enquiry",
  verify: "Verify your Greeni email",
  reset: "Reset your Greeni password",
  track: "Your private Greeni tracking link",
} as const;
export async function queueMail(
  t: Store,
  to: string,
  kind: keyof typeof subjects,
  body: string,
) {
  await t.query(
    "insert into email_outbox(recipient,subject,body) values($1,$2,$3)",
    [to, subjects[kind], body],
  );
}
export async function sendPending() {
  if (!env.RESEND_API_KEY) return;
  const mail = await rows<{
    id: string;
    recipient: string;
    subject: string;
    body: string;
  }>(
    "select id,recipient,subject,body from email_outbox where sent_at is null order by created_at limit 20",
  );
  for (const m of mail) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": m.id,
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [m.recipient],
        subject: m.subject,
        text: m.body,
      }),
    });
    await rows(
      "update email_outbox set attempts=attempts+1,sent_at=case when $2 then now() else null end where id=$1",
      [m.id, r.ok],
    );
  }
}
