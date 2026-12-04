import { createHash, randomBytes } from "node:crypto";
import { db, rows, type Store } from "./db";
import { assertCommerce, demo, env, gateway } from "./env";
import { queueMail } from "./mail";
import { insist, type Checkout } from "./validation";
import type { CartItem, User, Plan } from "./types";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
type Line = {
  variant_id: string | null;
  product_id: string | null;
  category_id: string | null;
  name: string;
  pack: string;
  quantity: number;
  price: number;
  available: number;
};
type Zone = { pin: string; charge: number; minimum: number; window: string };
type Coupon = {
  id: string;
  kind: string;
  amount: number;
  minimum: number;
  cap: number | null;
  usage_limit: number | null;
  per_customer: number | null;
  product_id: string | null;
  category_id: string | null;
};
export async function zone(t: Store, pin: string) {
  const [z] = await t.query<Zone>(
    "select * from delivery_zones where pin=$1 and active and ($2 or not demo)",
    [pin, demo],
  );
  insist(
    z,
    "Delivery is unavailable for this PIN code. Contact us to check nearby areas.",
  );
  return z;
}
export async function quote(
  t: Store,
  items: CartItem[],
  pin: string,
  coupon: string,
  email: string,
  planId?: string,
  lock = false,
) {
  const z = pin ? await zone(t, pin) : null;
  let plan: Plan | undefined;
  const lines: Line[] = [];
  if (planId) {
    [plan] = await t.query<Plan>(
      "select * from subscription_plans where id=$1 and active and ($2 or not demo)",
      [planId, demo],
    );
    insist(plan, "Plan unavailable.");
    lines.push({
      variant_id: null,
      product_id: null,
      category_id: null,
      name: plan.name,
      pack: plan.days + " days",
      quantity: 1,
      price: plan.price,
      available: 1,
    });
  } else {
    insist(items.length, "Your bag is empty.");
    for (const item of [...items].sort((a, b) =>
      a.variant_id.localeCompare(b.variant_id),
    )) {
      const [v] = await t.query<Omit<Line, "quantity">>(
        `select v.id variant_id,p.id product_id,p.category_id,p.name,v.pack,coalesce(v.sale_price,v.price) price,i.quantity-i.reserved available from product_variants v join products p on p.id=v.product_id join inventory i on i.variant_id=v.id where v.id=$1 and p.active and ($2 or not p.demo) ${lock ? "for update of i" : ""}`,
        [item.variant_id, demo],
      );
      insist(v, "An item is no longer available.");
      insist(
        v.available >= item.quantity,
        "Insufficient stock for " + v.name + ".",
      );
      lines.push({ ...v, quantity: item.quantity });
    }
  }
  const subtotal = lines.reduce((a, i) => a + i.price * i.quantity, 0);
  if (z)
    insist(
      subtotal >= z.minimum,
      "The minimum order for this PIN has not been reached.",
    );
  let discount = 0;
  let couponId: string | null = null;
  if (coupon) {
    insist(!plan, "Coupons apply to shop products only.");
    const [c] = await t.query<Coupon>(
      `select * from coupons where code=$1 and active and (expires_at is null or expires_at>now()) ${lock ? "for update" : ""}`,
      [coupon],
    );
    insist(c, "Coupon expired or unrecognised.");
    const eligible = lines
      .filter(
        (l) =>
          (!c.product_id || l.product_id === c.product_id) &&
          (!c.category_id || l.category_id === c.category_id),
      )
      .reduce((a, l) => a + l.price * l.quantity, 0);
    insist(
      eligible > 0 && subtotal >= c.minimum,
      "This basket does not qualify for that coupon.",
    );
    const [used] = await t.query<{ total: number; personal: number }>(
      "select count(*)::int total,count(*) filter(where email=$2)::int personal from coupon_redemptions where coupon_id=$1",
      [c.id, email],
    );
    insist(
      (!c.usage_limit || used.total < c.usage_limit) &&
        (!c.per_customer || used.personal < c.per_customer),
      "Coupon use limit reached.",
    );
    discount = Math.min(
      eligible,
      c.cap ?? eligible,
      c.kind === "fixed" ? c.amount : Math.floor((eligible * c.amount) / 100),
    );
    couponId = c.id;
  }
  const [settings] = await t.query<{ bps: number }>(
    "select (value::text)::int bps from site_settings where key='tax_bps'",
  );
  const tax = Math.round(
      ((subtotal - discount) * (settings?.bps || 0)) / 10000,
    ),
    delivery = z?.charge || 0;
  return {
    subtotal,
    discount,
    tax,
    delivery,
    total: subtotal - discount + tax + delivery,
    lines,
    couponId,
    zone: z,
    plan,
  };
}
export async function release(t: Store, id: string, reason: string) {
  const held = await t.query<{ variant_id: string; quantity: number }>(
    "update inventory_reservations set status='released' where order_id=$1 and status='held' returning variant_id,quantity",
    [id],
  );
  for (const h of held)
    await t.query(
      "update inventory set reserved=reserved-$1 where variant_id=$2",
      [h.quantity, h.variant_id],
    );
  await t.query("delete from coupon_redemptions where order_id=$1", [id]);
  await t.query("update orders set status='Cancelled' where id=$1", [id]);
  await t.query(
    "update subscriptions set status='cancelled' where status='pending' and id=(select subscription_id from orders where id=$1)",
    [id],
  );
  await t.query(
    "insert into order_status_history(order_id,status) values($1,$2)",
    [id, reason],
  );
}
export async function expire() {
  await (
    await db()
  ).transaction(async (t) => {
    const old = await t.query<{ id: string }>(
      "select id from orders where status='Pending Payment' and expires_at<now() order by id for update skip locked limit 80",
    );
    for (const o of old) await release(t, o.id, "Cancelled");
  });
}
type Order = {
  id: string;
  user_id: string | null;
  email: string;
  status: string;
  total: number;
  mode: string;
  provider_order: string | null;
  subscription_id: string | null;
  request_id: string;
};
export async function place(input: Checkout, user: User | null) {
  assertCommerce();
  if (!demo) {
    const [approval] = await rows<{ ready: boolean }>(
      "select exists(select 1 from site_settings where key='launch_approved' and value='true'::jsonb) and exists(select 1 from site_settings where key='policy_content' and value @> $1::jsonb) ready",
      [
        JSON.stringify(
          Object.fromEntries(
            [
              "privacy-policy",
              "terms-and-conditions",
              "shipping-policy",
              "refund-policy",
            ].map((k) => [k, { approved: true }]),
          ),
        ),
      ],
    );
    insist(
      approval?.ready,
      "Live commerce is awaiting business and policy approval.",
    );
  }
  await expire();
  const token = randomBytes(32).toString("hex");
  const order = await (
    await db()
  ).transaction(async (t) => {
    await t.query("select pg_advisory_xact_lock(hashtext($1))", [
      input.request_id,
    ]);
    const [old] = await t.query<Order>(
      "select * from orders where request_id=$1",
      [input.request_id],
    );
    if (old) {
      insist(
        old.email === input.email && old.user_id === (user?.id ?? null),
        "Checkout reference already in use.",
      );
      insist(
        old.status === "Pending Payment",
        "This checkout is already closed.",
      );
      return old;
    }
    const q = await quote(
      t,
      input.items,
      input.address.pin,
      input.coupon,
      input.email,
      input.plan_id,
      true,
    );
    let sid: string | null = null;
    if (q.plan) {
      insist(user, "Sign in to start a plan.", 401);
      insist(
        q.plan.frequency_days.includes(input.frequency || 0),
        "Choose an available delivery frequency.",
      );
      const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      insist(
        input.starts &&
          input.starts >= today &&
          input.starts <=
            new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
        "Choose a start date within the next 90 days.",
      );
      if (input.renew_id) {
        const [sub] = await t.query<{
          id: string;
          next_renewal: string;
          status: string;
          billing: string;
        }>(
          "select id,next_renewal::text,status,billing from subscriptions where id=$1 and user_id=$2 and plan_id=$3 for update",
          [input.renew_id, user.id, q.plan.id],
        );
        insist(
          sub &&
            sub.status === "active" &&
            sub.billing === "manual" &&
            input.starts >= String(sub.next_renewal).slice(0, 10),
          "This plan is unavailable for renewal on that date.",
        );
        const [pending] = await t.query(
          "select id from orders where subscription_id=$1 and status='Pending Payment'",
          [sub.id],
        );
        insist(!pending, "A renewal is already awaiting payment.");
        sid = sub.id;
      } else {
        const [sub] = await t.query<{ id: string }>(
          "insert into subscriptions(user_id,plan_id,plan_snapshot,address,frequency,starts,billing) values($1,$2,$3,$4,$5,$6,$7) returning id",
          [
            user.id,
            q.plan.id,
            JSON.stringify(q.plan),
            JSON.stringify(input.address),
            input.frequency,
            input.starts,
            input.recurring ? "recurring" : "manual",
          ],
        );
        sid = sub.id;
      }
    }
    const [o] = await t.query<Order>(
      `insert into orders(user_id,request_id,email,address,subtotal,discount,tax,delivery,total,tracking_hash,delivery_window,subscription_id,mode) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
      [
        user?.id ?? null,
        input.request_id,
        input.email,
        JSON.stringify({
          ...input.address,
          starts: input.starts,
          frequency: input.frequency,
        }),
        q.subtotal,
        q.discount,
        q.tax,
        q.delivery,
        q.total,
        hash(token),
        q.zone!.window,
        sid,
        gateway
          ? demo
            ? "razorpay-test"
            : "razorpay-live"
          : "local-simulation",
      ],
    );
    for (const l of q.lines) {
      await t.query(
        "insert into order_items(order_id,variant_id,name,pack,quantity,price) values($1,$2,$3,$4,$5,$6)",
        [o.id, l.variant_id, l.name, l.pack, l.quantity, l.price],
      );
      if (l.variant_id) {
        await t.query(
          "update inventory set reserved=reserved+$1 where variant_id=$2",
          [l.quantity, l.variant_id],
        );
        await t.query(
          "insert into inventory_reservations(variant_id,order_id,quantity,status) values($1,$2,$3,'held')",
          [l.variant_id, o.id, l.quantity],
        );
      }
    }
    if (q.couponId)
      await t.query(
        "insert into coupon_redemptions(coupon_id,order_id,email) values($1,$2,$3)",
        [q.couponId, o.id, input.email],
      );
    await t.query(
      "insert into order_status_history(order_id,status) values($1,'Pending Payment')",
      [o.id],
    );
    await queueMail(
      t,
      o.email,
      "order",
      "Your order reference is " +
        o.id +
        ". Track it privately at " +
        env.NEXT_PUBLIC_SITE_URL +
        "/order-tracking?token=" +
        token,
    );
    return o;
  });
  return order;
}
export async function settle(
  t: Store,
  id: string,
  providerPayment: string,
  amount: number,
) {
  const [o] = await t.query<
    Order & { address: { starts?: string; frequency?: number } }
  >("select * from orders where id=$1 for update", [id]);
  insist(o && o.total === amount, "Payment amount mismatch.");
  const [seen] = await t.query(
    "select order_id from payments where provider_payment=$1 and status in ('captured','needs_review')",
    [providerPayment],
  );
  if (seen) {
    insist(seen.order_id === id, "Payment reference mismatch.");
    return;
  }
  const late = o.status !== "Pending Payment";
  const [pay] = await t.query<{ id: string }>(
    "insert into payments(order_id,provider_payment,amount,status) values($1,$2,$3,$4) on conflict(provider_payment) do update set status=excluded.status returning id",
    [id, providerPayment, amount, late ? "needs_review" : "captured"],
  );
  if (late) return;
  const held = await t.query<{ variant_id: string; quantity: number }>(
    "update inventory_reservations set status='consumed' where order_id=$1 and status='held' returning *",
    [id],
  );
  for (const h of held) {
    await t.query(
      "update inventory set quantity=quantity-$1,reserved=reserved-$1 where variant_id=$2",
      [h.quantity, h.variant_id],
    );
    await t.query(
      "insert into inventory_movements(variant_id,delta,reason,order_id) values($1,$2,'Sale',$3)",
      [h.variant_id, -h.quantity, id],
    );
  }
  await t.query("update orders set status='Payment Confirmed' where id=$1", [
    id,
  ]);
  await t.query(
    "insert into order_status_history(order_id,status) values($1,'Payment Confirmed')",
    [id],
  );
  await queueMail(
    t,
    o.email,
    "payment",
    (amount === 0
      ? "Your discount covers the order. No payment is due."
      : o.mode === "local-simulation"
        ? "Local payment simulation recorded. No money moved."
        : "Payment received.") +
      " Order " +
      id,
  );
  if (o.subscription_id) {
    const [s] = await t.query<{
      days: number;
      frequency: number;
      start: string;
    }>(
      "select (plan_snapshot->>'days')::int days,frequency,coalesce($2::date,next_renewal,starts)::text start from subscriptions where id=$1 for update",
      [o.subscription_id, o.address.starts || null],
    );
    const frequency = o.address.frequency || s.frequency;
    await t.query(
      "insert into subscription_payments(subscription_id,payment_id) values($1,$2)",
      [o.subscription_id, pay.id],
    );
    await t.query(
      "update subscriptions set status='active',next_renewal=$2::date+$3::int,frequency=$4,address=$5 where id=$1",
      [
        o.subscription_id,
        s.start,
        s.days,
        frequency,
        JSON.stringify(o.address),
      ],
    );
    for (let offset = 0; offset < s.days; offset += frequency)
      await t.query(
        "insert into subscription_deliveries(subscription_id,scheduled) values($1,$2::date+$3::int) on conflict do nothing",
        [o.subscription_id, s.start, offset],
      );
    await queueMail(
      t,
      o.email,
      "subscription",
      "Your delivery calendar is now available in your Greeni account.",
    );
  }
}
export async function tracking(
  token: string,
  userId: string | null,
  id?: string,
) {
  const [o] = await rows<{
    id: string;
    status: string;
    mode: string;
    total: number;
    delivery_window: string;
    created_at: string;
  }>(
    "select id,status,mode,total,delivery_window,created_at from orders where (tracking_hash=$1 or (user_id=$2 and id=$3))",
    [hash(token), userId, id || null],
  );
  insist(o, "No order found for this link.", 404);
  return {
    ...o,
    history: await rows(
      "select status,created_at from order_status_history where order_id=$1 order by created_at,id",
      [o.id],
    ),
    items: await rows(
      "select name,pack,quantity,price from order_items where order_id=$1",
      [o.id],
    ),
    payments: await rows(
      "select amount,status,created_at from payments where order_id=$1",
      [o.id],
    ),
  };
}
