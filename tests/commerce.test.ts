import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { db, rows, one } from "../lib/db";
import { products, plans, categories, articles } from "../lib/catalog";
import { place, quote, zone, settle, expire, tracking } from "../lib/commerce";
import { adminAction } from "../lib/admin";
import { validSignature, webhook } from "../lib/payments";
import { env } from "../lib/env";
import { checkout } from "../lib/validation";
import { authAction } from "../lib/auth";
import type { User } from "../lib/types";
let variant: string, actor: User, other: User;
const addr = {
  name: "Test Grower",
  phone: "9000000000",
  line: "Development street 10",
  pin: "500089",
  city: "Hyderabad",
  instructions: "",
};
const input = (n = 1) =>
  checkout.parse({
    items: [{ variant_id: variant, quantity: n }],
    email: actor.email,
    address: addr,
    terms: true,
    request_id: randomUUID(),
  });
before(async () => {
  const p = await products();
  variant = p[0].variant_id;
  const make = async (email: string) => {
    const [u] = await rows<User>(
      "insert into profiles(email,name) values($1,$2) returning id,email,name,false admin",
      [email, "Test customer"],
    );
    return u;
  };
  actor = await make("grower@example.test");
  other = await make("other@example.test");
});
test("four categories, fourteen named products, three plans and three editorial articles", async () => {
  assert.equal((await products()).length, 14);
  assert.equal((await categories()).length, 4);
  assert.equal((await plans()).length, 3);
  assert.equal((await articles()).length, 3);
  for (const p of await products())
    assert.ok((await readFile("public" + p.image)).length > 500);
});
test("server validates PIN, price, taxes, stock and coupon restrictions", async () => {
  const t = await db();
  await assert.rejects(zone(t, "111111"), /unavailable/);
  assert.equal((await zone(t, "500089")).charge, 4000);
  const i = input(2);
  const q = await quote(t, i.items, i.address.pin, "GROW10", actor.email);
  assert.deepEqual(
    [q.subtotal, q.discount, q.tax, q.total],
    [29800, 2980, 0, 30820],
  );
  await assert.rejects(
    quote(t, input().items, "500089", "GROW10", actor.email),
    /qualify/,
  );
  await assert.rejects(
    quote(t, i.items, "500089", "NOPE", actor.email),
    /unrecognised/,
  );
  await assert.rejects(
    quote(t, input(999).items, "500089", "", actor.email),
    /stock/,
  );
});
test("guest checkout retries share one reservation and simulated settlement consumes once", async () => {
  const i = input(),
    o = await place(i, null),
    retry = await place(i, null);
  assert.equal(o.id, retry.id);
  const t = await db();
  await t.transaction((tx) => settle(tx, o.id, "fixture_capture", o.total));
  await t.transaction((tx) => settle(tx, o.id, "fixture_capture", o.total));
  assert.equal(
    (await rows("select id from payments where order_id=$1", [o.id])).length,
    1,
  );
  assert.equal(
    (
      await one("select status from inventory_reservations where order_id=$1", [
        o.id,
      ])
    ).status,
    "consumed",
  );
  await assert.rejects(tracking("", other.id, o.id), /No order/);
  const mail = await one<{ body: string }>(
    "select body from email_outbox where subject like '%order has%' and body like $1",
    ["%" + o.id + "%"],
  );
  const token = mail.body.split("token=")[1];
  assert.equal((await tracking(token, null)).id, o.id);
});
test("two competing checkouts cannot reserve the last pack twice, expired holds release", async () => {
  const v = (await products())[1].variant_id;
  await rows("update inventory set quantity=1 where variant_id=$1", [v]);
  const make = () => ({ ...input(), items: [{ variant_id: v, quantity: 1 }] });
  const bought = await Promise.allSettled([
    place(make(), actor),
    place(make(), other),
  ]);
  assert.equal(bought.filter((r) => r.status === "fulfilled").length, 1);
  const [order] = await rows<{ id: string }>(
    "select order_id id from inventory_reservations where variant_id=$1 and status='held'",
    [v],
  );
  await rows(
    "update orders set expires_at=now()-interval '1 minute' where id=$1",
    [order.id],
  );
  await expire();
  assert.equal(
    (await one("select reserved from inventory where variant_id=$1", [v]))
      .reserved,
    0,
  );
});
test("signed webhook deduplicates, rejects invalid signatures, records partial and full refunds", async () => {
  const i = input(),
    o = await place(i, actor);
  await rows(
    "update orders set provider_order='order_testfixture' where id=$1",
    [o.id],
  );
  env.RAZORPAY_WEBHOOK_SECRET = "fixture-only";
  const deliver = async (id: string, payload: object) => {
    const body = JSON.stringify(payload);
    await webhook(
      id,
      body,
      createHmac("sha256", "fixture-only").update(body).digest("hex"),
    );
  };
  const event = {
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_fixture",
          order_id: "order_testfixture",
          amount: o.total,
          currency: "INR",
          status: "captured",
        },
      },
    },
  };
  await assert.rejects(
    webhook("invalid", JSON.stringify(event), "bad"),
    /rejected/,
  );
  assert.equal(validSignature("x", "f".repeat(64), "secret"), false);
  await deliver("e-one", event);
  await deliver("e-one", event);
  assert.equal(
    (await rows("select id from payments where provider_payment='pay_fixture'"))
      .length,
    1,
  );
  const refund = (id: string, amount: number) => ({
    event: "refund.processed",
    payload: {
      refund: {
        entity: { id, payment_id: "pay_fixture", amount, status: "processed" },
      },
    },
  });
  await deliver("r-one", refund("rf_a", 100));
  assert.equal(
    (await one("select status from orders where id=$1", [o.id])).status,
    "Payment Confirmed",
  );
  await deliver("r-two", refund("rf_b", o.total - 100));
  assert.equal(
    (await one("select status from orders where id=$1", [o.id])).status,
    "Refunded",
  );
  env.RAZORPAY_WEBHOOK_SECRET = "";
});
test("subscriptions require ownership, schedule on payment, separate delivery pauses from billing", async () => {
  const plan = (await plans())[0],
    i = {
      ...input(),
      items: [],
      plan_id: plan.id,
      starts: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      frequency: 7,
    };
  await assert.rejects(place(i, null), /Sign in/);
  const o = await place(i, actor);
  await (
    await db()
  ).transaction((t) => settle(t, o.id, "sub_fixture", o.total));
  assert.equal(
    (
      await rows(
        "select id from subscription_deliveries where subscription_id=$1",
        [o.subscription_id],
      )
    ).length,
    4,
  );
  await adminAction(actor.id, {
    module: "subscriptions",
    id: o.subscription_id,
    action: "pause deliveries",
  });
  const s = await one("select status,billing from subscriptions where id=$1", [
    o.subscription_id,
  ]);
  assert.deepEqual([s.status, s.billing], ["paused", "manual"]);
  await assert.rejects(tracking("", other.id, o.id));
});
test("inventory operations audit the change and preserve held stock", async () => {
  const inv = await one<{ id: string }>(
    "select id from inventory where variant_id=$1",
    [variant],
  );
  await adminAction(actor.id, {
    module: "inventory",
    id: inv.id,
    delta: 5,
    reason: "Stock count",
  });
  await assert.rejects(
    adminAction(actor.id, {
      module: "inventory",
      id: inv.id,
      delta: -100,
      reason: "Invalid count",
    }),
    /reservations/,
  );
  assert.ok(
    await one("select id from admin_audit_logs where record_id=$1", [inv.id]),
  );
});
test("product edits flow into storefront and keep past line snapshots unchanged", async () => {
  const p = await one("select * from products order by id limit 1");
  await adminAction(actor.id, {
    ...p,
    module: "products",
    name: "Broccoli harvest",
  });
  assert.equal((await products())[0].name, "Broccoli harvest");
  assert.equal(
    (
      await one("select name from order_items where variant_id=$1 limit 1", [
        variant,
      ])
    ).name,
    "Broccoli Microgreens",
  );
});
test("development registration, confirmation, password reset and one-use tokens", async () => {
  const email = "registration@example.test",
    password = "test-password-123";
  await authAction("register", { email, password, name: "Grower" });
  await assert.rejects(authAction("login", { email, password }), /Verify/);
  const first = await one<{ body: string }>(
    "select body from email_outbox where recipient=$1 and subject like 'Verify%'",
    [email],
  );
  const token = first.body.split("verify=")[1];
  await authAction("verify", { token });
  await assert.rejects(authAction("verify", { token }), /expired/);
  await authAction("forgot-password", { email });
  const reset = await one<{ body: string }>(
    "select body from email_outbox where recipient=$1 and subject like 'Reset%'",
    [email],
  );
  await authAction("reset-password", {
    token: reset.body.split("token=")[1],
    password: "new-password-124",
  });
  await assert.rejects(authAction("login", { email, password }), /incorrect/);
});

test("a fully discounted order with free delivery settles without calling a gateway", async () => {
  const { checkoutGateway } = await import("../lib/payments");
  await rows(
    "insert into delivery_zones(pin,area,charge,minimum,\"window\",active) values('500001','Test-only free delivery',0,0,'Test delivery',true)",
  );
  await rows(
    "insert into coupons(code,kind,amount,active) values('FULLCOVER','percent',100,true)",
  );
  const v = input(),
    o = await place(
      { ...v, address: { ...v.address, pin: "500001" }, coupon: "FULLCOVER" },
      actor,
    );
  assert.equal(o.total, 0);
  assert.equal((await checkoutGateway(o.id)).mode, "covered");
  assert.equal(
    (await one("select status from orders where id=$1", [o.id])).status,
    "Payment Confirmed",
  );
});
