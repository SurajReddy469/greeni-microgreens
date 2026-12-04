import { createHmac, timingSafeEqual } from "node:crypto";
import { db, one, type Store } from "./db";
import { env, gateway, local } from "./env";
import { settle } from "./commerce";
import { queueMail } from "./mail";
import { insist } from "./validation";
export function validSignature(body: string, signature: string, key: string) {
  if (!key || !/^([0-9a-f]{64})$/i.test(signature)) return false;
  return timingSafeEqual(
    createHmac("sha256", key).update(body).digest(),
    Buffer.from(signature, "hex"),
  );
}
interface Provider {
  period?: string;
  interval?: number;
  id: string;
  amount: number;
  currency: string;
  status: string;
  order_id?: string;
  plan_id?: string;
  item?: { amount: number; currency: string };
  notes?: { greeni_order?: string };
  items?: Provider[];
}
export async function razor(path: string, data?: object): Promise<Provider> {
  const r = await fetch("https://api.razorpay.com/v1/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      Authorization:
        "Basic " +
        Buffer.from(
          env.NEXT_PUBLIC_RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET,
        ).toString("base64"),
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  insist(
    r.ok,
    "The payment provider could not complete this request. Please retry.",
    502,
  );
  return r.json();
}
export async function checkoutGateway(id: string) {
  const priced = await one<{ total: number }>(
    "select total from orders where id=$1",
    [id],
  );
  insist(priced, "Order unavailable.");
  if (priced.total === 0) {
    await (await db()).transaction((t) => settle(t, id, "covered_" + id, 0));
    return { mode: "covered", id };
  }
  if (!gateway) {
    insist(local, "Payment configuration required.");
    return { mode: "local", id };
  }
  return (await db()).transaction(async (t) => {
    const [o] = await t.query<{
      id: string;
      total: number;
      status: string;
      provider_order: string | null;
      subscription_id: string | null;
    }>("select * from orders where id=$1 for update", [id]);
    insist(o.status === "Pending Payment", "This order is closed.");
    const [s] = o.subscription_id
      ? await t.query<{
          id: string;
          billing: string;
          provider_plan: string;
          days: number;
        }>(
          "select s.id,s.billing,p.provider_plan,p.days from subscriptions s join subscription_plans p on p.id=s.plan_id where s.id=$1",
          [o.subscription_id],
        )
      : [];
    const recurring = s?.billing === "recurring";
    let reference = o.provider_order;
    if (!reference) {
      if (recurring) {
        insist(
          process.env.ENABLE_RECURRING === "true" && s.provider_plan,
          "Recurring billing is unavailable for this plan.",
        );
        const plan = await razor(
          "plans/" + encodeURIComponent(s.provider_plan),
        );
        insist(
          plan.item?.amount === o.total && plan.item.currency === "INR",
          "Recurring plan amount must match the full payable total.",
        );
        insist(
          (plan.period === "daily" && plan.interval === s.days) ||
            (plan.period === "weekly" && Number(plan.interval) * 7 === s.days),
          "Recurring billing interval must match the configured delivery cycle in days.",
        );
        const sub = await razor("subscriptions", {
          plan_id: s.provider_plan,
          total_count: 12,
          quantity: 1,
          customer_notify: 1,
          notes: { greeni_order: id },
        });
        reference = sub.id;
        await t.query("update subscriptions set provider_id=$1 where id=$2", [
          sub.id,
          s.id,
        ]);
      } else
        reference = (
          await razor("orders", {
            amount: o.total,
            currency: "INR",
            receipt: id,
            notes: { greeni_order: id },
          })
        ).id;
      await t.query("update orders set provider_order=$1 where id=$2", [
        reference,
        id,
      ]);
    }
    return {
      mode: recurring ? "subscription" : "razorpay",
      key: env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      reference,
      id,
      amount: o.total,
    };
  });
}
export async function reconcileCallback(
  id: string,
  payment: string,
  signature: string,
) {
  insist(/^pay_[\w]+$/.test(payment), "Invalid payment reference.");
  const o = await one<{ provider_order: string; total: number }>(
    "select provider_order,total from orders where id=$1",
    [id],
  );
  insist(o?.provider_order, "Payment reference unavailable.");
  const recurring = o.provider_order.startsWith("sub_");
  insist(
    validSignature(
      recurring
        ? payment + "|" + o.provider_order
        : o.provider_order + "|" + payment,
      signature,
      env.RAZORPAY_KEY_SECRET || "",
    ),
    "Payment signature rejected.",
    403,
  );
  const p = await razor("payments/" + payment);
  insist(
    p.currency === "INR" && p.amount === o.total,
    "Payment amount mismatch.",
  );
  if (!recurring) {
    insist(p.order_id === o.provider_order, "Order reference mismatch.");
    if (p.status === "captured")
      await (await db()).transaction((t) => settle(t, id, payment, p.amount));
  }
}
type Entity = {
  id: string;
  order_id?: string;
  payment_id?: string;
  amount: number;
  currency?: string;
  status: string;
  notes?: { greeni_order?: string };
};
async function recurringCharge(t: Store, sub: Entity, p: Entity) {
  const [s] = await t.query<{
    id: string;
    next_renewal: string;
    user_id: string;
    status: string;
    address: object;
    frequency: number;
  }>(
    "select id,next_renewal::text,user_id,status,address,frequency from subscriptions where provider_id=$1 for update",
    [sub.id],
  );
  insist(s, "Subscription reference is unavailable.");
  const [found] = await t.query(
    "select id from payments where provider_payment=$1 and status='captured'",
    [p.id],
  );
  if (found) return;
  const [first] = await t.query<{
    id: string;
    total: number;
    email: string;
    status: string;
    mode: string;
  }>("select * from orders where provider_order=$1", [sub.id]);
  insist(
    first && p.currency === "INR" && first.total === p.amount,
    "Recurring charge mismatch.",
  );
  if (s.status === "cancelled" || s.status === "completed") {
    await t.query(
      "insert into payments(order_id,provider_payment,amount,status) values($1,$2,$3,'needs_review') on conflict do nothing",
      [first.id, p.id, p.amount],
    );
    return;
  }
  let orderId = first.id;
  if (s.next_renewal) {
    const [o] = await t.query<{ id: string }>(
      `insert into orders(user_id,request_id,email,address,subtotal,discount,tax,delivery,total,tracking_hash,subscription_id,mode,delivery_window) select user_id,gen_random_uuid(),email,$2,subtotal,discount,tax,delivery,total,gen_random_uuid()::text,subscription_id,mode,delivery_window from orders where id=$1 returning id`,
      [
        first.id,
        JSON.stringify({
          ...s.address,
          starts: String(s.next_renewal).slice(0, 10),
          frequency: s.frequency,
        }),
      ],
    );
    orderId = o.id;
    await t.query(
      "insert into order_items(order_id,name,pack,price,quantity) select $1,name,pack,price,quantity from order_items where order_id=$2",
      [orderId, first.id],
    );
  }
  await settle(t, orderId, p.id, p.amount);
  if (s.status === "paused") {
    await t.query("update subscriptions set status='paused' where id=$1", [
      s.id,
    ]);
    await t.query(
      "update subscription_deliveries set status='Paused' where subscription_id=$1 and scheduled>=current_date and status='Scheduled'",
      [s.id],
    );
  }
}
export async function webhook(eventId: string, raw: string, signature: string) {
  insist(
    validSignature(raw, signature, env.RAZORPAY_WEBHOOK_SECRET || ""),
    "Webhook signature rejected.",
    403,
  );
  insist(
    eventId.length > 0 && eventId.length <= 200,
    "Missing webhook event ID.",
  );
  const event = JSON.parse(raw) as {
    event: string;
    payload: Record<string, { entity: Entity }>;
  };
  await (
    await db()
  ).transaction(async (t) => {
    const inserted = await t.query(
      "insert into payment_webhook_events(provider_event,event) values($1,$2) on conflict do nothing returning id",
      [eventId, event.event],
    );
    if (!inserted.length) return;
    const p = event.payload.payment?.entity,
      sub = event.payload.subscription?.entity,
      r = event.payload.refund?.entity;
    if (event.event === "subscription.charged" && sub && p) {
      await recurringCharge(t, sub, p);
      return;
    }
    if (sub && event.event === "subscription.cancelled") {
      await t.query(
        "update subscriptions set status='cancelled',request=null where provider_id=$1",
        [sub.id],
      );
      await t.query(
        "update subscription_deliveries set status='Cancelled' where subscription_id=(select id from subscriptions where provider_id=$1) and scheduled>=current_date and status in ('Scheduled','Paused')",
        [sub.id],
      );
      return;
    }
    if (
      p &&
      ["payment.captured", "order.paid", "payment.failed"].includes(event.event)
    ) {
      const [o] = await t.query<{ id: string; total: number }>(
        "select id,total from orders where provider_order=$1",
        [p.order_id || ""],
      );
      if (!o) return;
      insist(
        p.currency === "INR" && p.amount === o.total,
        "Payment data mismatch.",
      );
      if (event.event === "payment.failed")
        await t.query(
          "insert into payments(order_id,provider_payment,amount,status) values($1,$2,$3,'failed') on conflict do nothing",
          [o.id, p.id, p.amount],
        );
      else if (p.status === "captured") await settle(t, o.id, p.id, p.amount);
    }
    if (
      r &&
      ["refund.created", "refund.processed", "refund.failed"].includes(
        event.event,
      )
    ) {
      const [pay] = await t.query<{
        id: string;
        order_id: string;
        amount: number;
      }>("select * from payments where provider_payment=$1 for update", [
        r.payment_id,
      ]);
      insist(pay, "Awaiting original payment.", 409);
      await t.query(
        "insert into refunds(order_id,payment_id,provider_refund,amount,status) values($1,$2,$3,$4,$5) on conflict(provider_refund) do update set status=excluded.status where refunds.status<>'processed'",
        [pay.order_id, pay.id, r.id, r.amount, r.status],
      );
      const [sum] = await t.query<{ amount: number }>(
        "select coalesce(sum(amount),0)::int amount from refunds where order_id=$1 and status='processed'",
        [pay.order_id],
      );
      if (sum.amount >= pay.amount) {
        const [o] = await t.query<{ email: string }>(
          "update orders set status='Refunded' where id=$1 and status<>'Refunded' returning email",
          [pay.order_id],
        );
        if (o) {
          await t.query(
            "insert into order_status_history(order_id,status) values($1,'Refunded')",
            [pay.order_id],
          );
          await queueMail(
            t,
            o.email,
            "status",
            "Your order " + pay.order_id + " has been refunded.",
          );
        }
      }
    }
  });
}
