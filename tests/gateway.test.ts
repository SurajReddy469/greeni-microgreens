import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import path from "node:path";
test("Razorpay order, verified capture and recurring charge contracts with an offline provider fixture", async (t) => {
  const base = process.env.GREENI_DATA_DIR;
  if (!base || !base.includes(".greeni-tests-"))
    throw Error("Isolated test directory required.");
  process.env.GREENI_DATA_DIR = path.join(base, "gateway");
  process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_test_fixture";
  process.env.RAZORPAY_KEY_SECRET = "fixture-key";
  process.env.RAZORPAY_WEBHOOK_SECRET = "fixture-hook";
  process.env.ENABLE_RECURRING = "true";
  const { checkoutGateway, reconcileCallback, webhook } =
    await import("../lib/payments");
  const { place } = await import("../lib/commerce");
  const { checkout } = await import("../lib/validation");
  const { rows, one } = await import("../lib/db");
  const { products, plans } = await import("../lib/catalog");
  const p = (await products())[0],
    plan = (await plans())[0],
    email = "providerfixture@example.test";
  const [u] = await rows<{
    id: string;
    name: string;
    email: string;
    admin: boolean;
  }>(
    "insert into profiles(name,email) values('Fixture',$1) returning id,name,email,false admin",
    [email],
  );
  const input = checkout.parse({
    request_id: randomUUID(),
    email,
    address: {
      name: "Fixture",
      phone: "9000000000",
      city: "Hyderabad",
      line: "Test delivery address",
      pin: "500089",
    },
    terms: true,
    items: [{ variant_id: p.variant_id, quantity: 1 }],
  });
  const o = await place(input, u);
  let requests = 0;
  let recurringTotal = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/orders") && init?.method === "POST") {
        requests++;
        const payload = JSON.parse(String(init.body));
        assert.equal(payload.amount, o.total);
        return Response.json({ id: "order_fixture_contract" });
      }
      if (url.endsWith("/payments/pay_fixture_contract"))
        return Response.json({
          id: "pay_fixture_contract",
          order_id: "order_fixture_contract",
          status: "captured",
          currency: "INR",
          amount: o.total,
        });
      if (url.endsWith("/plans/plan_fixture"))
        return Response.json({
          id: "plan_fixture",
          period: "weekly",
          interval: 4,
          item: { amount: recurringTotal, currency: "INR" },
        });
      if (url.endsWith("/subscriptions") && init?.method === "POST")
        return Response.json({ id: "sub_fixture_contract" });
      throw Error("Unexpected provider request.");
    },
  );
  assert.equal((await checkoutGateway(o.id)).mode, "razorpay");
  await checkoutGateway(o.id);
  assert.equal(requests, 1);
  await assert.rejects(
    reconcileCallback(o.id, "pay_fixture_contract", "0".repeat(64)),
    /rejected/,
  );
  const sig = createHmac("sha256", "fixture-key")
    .update("order_fixture_contract|pay_fixture_contract")
    .digest("hex");
  await reconcileCallback(o.id, "pay_fixture_contract", sig);
  assert.equal(
    (await one("select status from orders where id=$1", [o.id])).status,
    "Payment Confirmed",
  );
  await rows(
    "update subscription_plans set provider_plan='plan_fixture' where id=$1",
    [plan.id],
  );
  const subOrder = await place(
    {
      ...input,
      items: [],
      request_id: randomUUID(),
      plan_id: plan.id,
      frequency: 7,
      starts: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      recurring: true,
    },
    u,
  );
  recurringTotal = subOrder.total;
  assert.equal((await checkoutGateway(subOrder.id)).mode, "subscription");
  const notify = async (id: string) => {
    const raw = JSON.stringify({
      event: "subscription.charged",
      payload: {
        subscription: {
          entity: { id: "sub_fixture_contract", status: "active" },
        },
        payment: {
          entity: {
            id,
            amount: subOrder.total,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    await webhook(
      "evt_" + id,
      raw,
      createHmac("sha256", "fixture-hook").update(raw).digest("hex"),
    );
  };
  await notify("pay_cycle1");
  await notify("pay_cycle2");
  await notify("pay_cycle2");
  assert.equal(
    (
      await rows(
        "select id from subscription_payments where subscription_id=$1",
        [subOrder.subscription_id],
      )
    ).length,
    2,
  );
  assert.equal(
    (
      await rows(
        "select id from subscription_deliveries where subscription_id=$1",
        [subOrder.subscription_id],
      )
    ).length,
    8,
  );
});
