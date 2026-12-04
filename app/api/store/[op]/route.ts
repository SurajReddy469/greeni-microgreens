import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db, rows, one, type Store } from "@/lib/db";
import { authAction, currentUser, requireUser, digest } from "@/lib/auth";
import { env, local, gateway, demo } from "@/lib/env";
import {
  address,
  basket,
  checkout,
  email,
  insist,
  message,
  phone,
  pin,
  Problem,
  short,
  uuid,
} from "@/lib/validation";
import { expire, place, quote, settle, zone } from "@/lib/commerce";
import { checkoutGateway, reconcileCallback } from "@/lib/payments";
import { queueMail, sendPending } from "@/lib/mail";
import { adminAction } from "@/lib/admin";
import type { CartItem } from "@/lib/types";
async function limit(key: string, max: number) {
  const [row] = await rows<{ hits: number }>(
    `insert into rate_limits(key,expires_at) values($1,now()+interval '10 minutes') on conflict(key) do update set hits=case when rate_limits.expires_at<=now() then 1 else rate_limits.hits+1 end,expires_at=case when rate_limits.expires_at<=now() then excluded.expires_at else rate_limits.expires_at end returning hits`,
    [key],
  );
  insist(
    row.hits <= max,
    "Too many attempts. Please try again in ten minutes.",
    429,
  );
}
async function cart(
  t: Store,
  user: string,
  items: CartItem[],
  merge: boolean,
  mergeId?: string,
) {
  await t.query("select pg_advisory_xact_lock(hashtext($1))", [user]);
  const [c] = await t.query<{ id: string }>(
    "insert into carts(user_id) values($1) on conflict(user_id) do update set user_id=excluded.user_id returning id",
    [user],
  );
  if (!merge) await t.query("delete from cart_items where cart_id=$1", [c.id]);
  if (merge && mergeId) {
    const first = await t.query(
      "insert into cart_merges(user_id,merge_key) values($1,$2) on conflict do nothing returning id",
      [user, mergeId],
    );
    if (!first.length) items = [];
  }
  for (const i of items) {
    const [stock] = await t.query<{ qty: number }>(
      "select quantity-reserved qty from inventory where variant_id=$1",
      [i.variant_id],
    );
    if (!stock?.qty) continue;
    await t.query(
      `insert into cart_items(cart_id,variant_id,quantity) values($1,$2,least($3,$4::int)) on conflict(cart_id,variant_id) do update set quantity=${merge ? "least(cart_items.quantity+excluded.quantity,$4::int)" : "excluded.quantity"}`,
      [c.id, i.variant_id, i.quantity, stock.qty],
    );
  }
  return {
    items: await t.query(
      "select variant_id,quantity from cart_items where cart_id=$1 order by created_at,id",
      [c.id],
    ),
  };
}
async function run(op: string, d: Record<string, unknown>, req: Request) {
  if (
    [
      "login",
      "register",
      "forgot-password",
      "reset-password",
      "verify",
      "logout",
    ].includes(op)
  ) {
    const e = ["login", "register", "forgot-password"].includes(op)
      ? email.parse(d.email)
      : undefined;
    await limit(
      "auth:" +
        op +
        ":" +
        digest(
          (e || "") + (req.headers.get("x-vercel-forwarded-for") || "local"),
        ),
      12,
    );
    const password = ["login", "register", "reset-password"].includes(op)
      ? z
          .string()
          .min(op === "login" ? 1 : 10)
          .max(128)
          .parse(d.password)
      : undefined;
    await authAction(op, {
      email: e,
      password,
      name: op === "register" ? short.parse(d.name) : undefined,
      token: String(d.token || ""),
    });
    return {};
  }
  if (op === "pin") return zone(await db(), pin.parse(d.pin));
  if (op === "quote") {
    await expire();
    const q = await quote(
      await db(),
      basket.parse(d.items),
      d.pin ? pin.parse(d.pin) : "",
      String(d.coupon || "")
        .trim()
        .toUpperCase(),
      String(d.email || "").toLowerCase(),
      d.plan_id ? uuid.parse(d.plan_id) : undefined,
    );
    return {
      subtotal: q.subtotal,
      discount: q.discount,
      tax: q.tax,
      delivery: q.delivery,
      total: q.total,
      lines: q.lines,
      window: q.zone?.window,
    };
  }
  if (op === "checkout") {
    const v = checkout.parse(d),
      u = await currentUser();
    if (u) insist(v.email === u.email, "Use the email on your account.");
    if (v.recurring)
      insist(
        gateway &&
          process.env.ENABLE_RECURRING === "true" &&
          v.plan_id &&
          !v.renew_id,
        "Recurring billing unavailable.",
      );
    const o = await place(v, u);
    return checkoutGateway(o.id);
  }
  if (op === "simulate") {
    insist(local && !gateway && demo, "Local simulation is unavailable.", 403);
    const id = uuid.parse(d.id),
      reference = uuid.parse(d.request_id);
    await (
      await db()
    ).transaction(async (t) => {
      const [o] = await t.query<{ total: number; status: string }>(
        "select total,status from orders where id=$1 and request_id=$2 and mode='local-simulation' and expires_at>now() for update",
        [id, reference],
      );
      insist(
        o && ["Pending Payment", "Payment Confirmed"].includes(o.status),
        "This simulation has expired.",
      );
      await settle(t, id, "demo_" + id, o.total);
    });
    return {};
  }
  if (op === "verify-payment") {
    await reconcileCallback(
      uuid.parse(d.id),
      short.parse(d.payment),
      short.parse(d.signature),
    );
    return {};
  }
  if (op === "newsletter") {
    insist(d.consent === true, "Consent is required.");
    await rows(
      "insert into newsletter_subscribers(email) values($1) on conflict do nothing",
      [email.parse(d.email)],
    );
    return {};
  }
  if (["contact", "bulk", "workshop"].includes(op)) {
    const name = short.parse(d.name),
      mail = email.parse(d.email),
      mobile = d.phone ? phone.parse(d.phone) : "";
    const details =
      op === "bulk"
        ? z
            .object({
              business: short,
              type: short,
              location: short,
              varieties: short,
              quantity: short,
              frequency: short,
              notes: z.string().max(4000).optional(),
            })
            .parse(d)
        : z
            .object({ message, workshop: z.string().max(180).optional() })
            .parse(d);
    if (op === "bulk") phone.parse(mobile);
    const table = {
      contact: "contact_enquiries",
      bulk: "bulk_enquiries",
      workshop: "workshop_enquiries",
    }[op];
    await (
      await db()
    ).transaction(async (t) => {
      await t.query(
        `insert into ${table}(name,email,phone,details) values($1,$2,$3,$4)`,
        [name, mail, mobile, JSON.stringify(details)],
      );
      await queueMail(
        t,
        mail,
        "enquiry",
        "Thank you, " +
          name +
          ". Greeni received your " +
          op +
          " enquiry and will reply using the contact details you provided.",
      );
    });
    return {};
  }
  if (op === "track-link") {
    const mail = email.parse(d.email),
      id = uuid.parse(d.id);
    const token = randomBytes(32).toString("hex");
    await (
      await db()
    ).transaction(async (t) => {
      const match = await t.query(
        "update orders set tracking_hash=$1 where id=$2 and email=$3 returning id",
        [digest(token), id, mail],
      );
      if (match.length)
        await queueMail(
          t,
          mail,
          "track",
          env.NEXT_PUBLIC_SITE_URL + "/order-tracking?token=" + token,
        );
    });
    return {};
  }
  const u = await requireUser(op === "admin");
  if (op === "admin") {
    await adminAction(u.id, d);
    return {};
  }
  if (op === "cart-merge" || op === "cart-save")
    return (await db()).transaction((t) =>
      cart(
        t,
        u.id,
        basket.parse(d.items),
        op === "cart-merge",
        d.merge_id ? uuid.parse(d.merge_id) : undefined,
      ),
    );
  if (op === "profile") {
    await rows("update profiles set name=$1,phone=$2 where id=$3", [
      short.parse(d.name),
      d.phone ? phone.parse(d.phone) : "",
      u.id,
    ]);
    return {};
  }
  if (op === "address") {
    const a = address.parse(d),
      label = short.parse(d.label);
    if (d.id) {
      const result = await rows(
        "update addresses set label=$1,address=$2 where user_id=$3 and id=$4 returning id",
        [label, JSON.stringify(a), u.id, uuid.parse(d.id)],
      );
      insist(result.length, "Address unavailable.");
    } else
      await rows(
        "insert into addresses(user_id,label,address) values($1,$2,$3)",
        [u.id, label, JSON.stringify(a)],
      );
    return {};
  }
  if (op === "remove-address") {
    await rows("delete from addresses where id=$1 and user_id=$2", [
      uuid.parse(d.id),
      u.id,
    ]);
    return {};
  }
  if (op === "review") {
    const id = uuid.parse(d.product_id),
      body = message.parse(d.body),
      rating = z.coerce.number().int().min(1).max(5).parse(d.rating);
    const verified = await one(
      "select o.id from orders o join order_items i on i.order_id=o.id join product_variants v on v.id=i.variant_id where o.user_id=$1 and v.product_id=$2 and o.status='Delivered' limit 1",
      [u.id, id],
    );
    insist(verified, "You can review a product after your order is delivered.");
    await rows(
      "insert into reviews(user_id,product_id,rating,body) values($1,$2,$3,$4) on conflict(user_id,product_id) do update set rating=excluded.rating,body=excluded.body,approved=false",
      [u.id, id, rating, body],
    );
    return {};
  }
  if (op === "remove-review") {
    await rows("delete from reviews where id=$1 and user_id=$2", [
      uuid.parse(d.id),
      u.id,
    ]);
    return {};
  }
  if (op === "subscription-request") {
    const result = await rows(
      "update subscriptions set request=$1 where id=$2 and user_id=$3 and status in ('active','paused') returning id",
      [
        z
          .enum(["pause deliveries", "resume deliveries", "cancel"])
          .parse(d.action),
        uuid.parse(d.id),
        u.id,
      ],
    );
    insist(result.length, "Subscription unavailable.");
    return {};
  }
  if (op === "cancel-request") {
    const result = await rows(
      "update orders set cancellation_requested=true where id=$1 and user_id=$2 and status in ('Payment Confirmed','Order Confirmed','Preparing','Packed') returning id",
      [uuid.parse(d.id), u.id],
    );
    insist(result.length, "Order unavailable for cancellation.");
    return {};
  }
  throw new Problem("Unknown action.", 404);
}
export async function POST(
  req: Request,
  { params }: { params: Promise<{ op: string }> },
) {
  try {
    const origin = req.headers.get("origin");
    insist(
      origin === new URL(req.url).origin || origin === env.NEXT_PUBLIC_SITE_URL,
      "Origin check failed.",
      403,
    );
    insist(
      req.headers.get("content-type")?.startsWith("application/json"),
      "JSON required.",
      415,
    );
    const body = await req.text();
    insist(body.length <= 100000, "Request is too large.", 413);
    const { op } = await params;
    const ip = req.headers.get("x-vercel-forwarded-for") || "local";
    await limit(
      "route:" + op + ":" + digest(ip),
      ["quote", "cart-save", "cart-merge", "pin"].includes(op)
        ? 300
        : op === "admin"
          ? 120
          : 45,
    );
    const result = await run(
      op,
      z.record(z.string(), z.unknown()).parse(JSON.parse(body)),
      req,
    );
    if (env.RESEND_API_KEY) await sendPending().catch(() => {});
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const status =
      e instanceof Problem
        ? e.status
        : e instanceof z.ZodError || e instanceof SyntaxError
          ? 400
          : 500;
    if (status === 500)
      console.error(
        "Store request failed",
        e instanceof Error ? e.name + ": " + e.message : "Unexpected error",
      );
    const error =
      e instanceof Problem
        ? e.message
        : e instanceof z.ZodError
          ? e.issues
              .map(
                (i) =>
                  (i.path.join(".") ? i.path.join(".") + ": " : "") + i.message,
              )
              .slice(0, 3)
              .join(". ")
          : status === 400
            ? "Invalid request."
            : "The request could not be saved. Check the supplied values and try again.";
    return Response.json({ error }, { status });
  }
}
