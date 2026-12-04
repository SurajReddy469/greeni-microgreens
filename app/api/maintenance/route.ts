import { reconcilePending } from "@/lib/reconcile";
import { expire } from "@/lib/commerce";
import { sendPending, queueMail } from "@/lib/mail";
import { db } from "@/lib/db";
import { digest } from "@/lib/auth";
import { timingSafeEqual } from "node:crypto";
export async function GET(r: Request) {
  const s = process.env.CRON_SECRET;
  if (
    !s ||
    !timingSafeEqual(
      Buffer.from(digest(r.headers.get("authorization") || "")),
      Buffer.from(digest("Bearer " + s)),
    )
  )
    return new Response(null, { status: 403 });
  await reconcilePending();
  await expire();
  await (
    await db()
  ).transaction(async (t) => {
    const due = await t.query<{
      id: string;
      email: string;
      next_renewal: string;
    }>(
      "select s.id,p.email,s.next_renewal::text from subscriptions s join profiles p on p.id=s.user_id where s.billing='manual' and s.status='active' and next_renewal between current_date and current_date+3",
    );
    for (const sub of due) {
      const result = await t.query(
        "insert into payment_webhook_events(provider_event,event) values($1,'local.renewal_reminder') on conflict do nothing returning id",
        ["reminder:" + sub.id + ":" + sub.next_renewal],
      );
      if (result.length)
        await queueMail(
          t,
          sub.email,
          "renewal",
          "Your manual plan is due for renewal on " +
            sub.next_renewal +
            ". Visit your account to renew.",
        );
    }
  });
  await sendPending();
  return Response.json({ ok: true });
}
