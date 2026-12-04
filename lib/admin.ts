import { z } from "zod";
import { db, type Store } from "./db";
import { modules } from "./admin-schema";
import { insist, uuid, pin, short } from "./validation";
import { release } from "./commerce";
import { queueMail } from "./mail";
import { lifecycle } from "./types";
import { env } from "./env";
import { razor } from "./payments";
function value(type: string, v: unknown) {
  const s = String(v ?? "").trim();
  if (type === "bool") return v === true || v === "true";
  if (type === "pin") return pin.parse(s);
  if (type === "slug")
    return z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(160)
      .parse(s);
  if (type === "code")
    return z
      .string()
      .regex(/^[A-Z0-9_-]{2,40}$/)
      .parse(s.toUpperCase());
  if (type.startsWith("enum:")) {
    insist(type.slice(5).split(",").includes(s), "Choose a listed option.");
    return s;
  }
  if (
    [
      "nullable",
      "nullable-money",
      "optional-positive",
      "datetime",
      "optional-products",
      "optional-categories",
    ].includes(type) &&
    !s
  )
    return null;
  if (
    ["positive", "money", "nullable-money", "optional-positive"].includes(type)
  ) {
    insist(s !== "" && /^\d+$/.test(s), "Enter a whole number.");
    return z.coerce
      .number()
      .int()
      .min(type.includes("positive") ? 1 : 0)
      .max(100000000)
      .parse(s);
  }
  if (
    [
      "categories",
      "products",
      "blog_categories",
      "optional-products",
      "optional-categories",
    ].includes(type)
  )
    return uuid.parse(s);
  if (type === "days")
    return z
      .array(z.coerce.number().int().min(1).max(90))
      .min(1)
      .max(15)
      .parse(s.split(","));
  if (type === "datetime") return z.coerce.date().parse(s).toISOString();
  if (type === "optional-long") return z.string().max(4000).parse(s);
  if (type === "long") return z.string().min(1).max(40000).parse(s);
  if (type === "optional" || type === "nullable")
    return z.string().max(500).parse(s);
  if (type === "image") {
    insist(
      /^\/images\/[a-z0-9-]+\.webp$/.test(s) ||
        /^\/api\/media\/[a-f0-9-]+\.webp$/.test(s) ||
        Boolean(
          env.NEXT_PUBLIC_SUPABASE_URL &&
          s.startsWith(
            env.NEXT_PUBLIC_SUPABASE_URL +
              "/storage/v1/object/public/product-images/",
          ),
        ),
      "Use a local or uploaded product image.",
    );
    return s;
  }
  if (type === "json") return JSON.stringify(JSON.parse(s));
  return short.parse(s);
}
export async function audit(
  t: Store,
  user: string,
  action: string,
  entity: string,
  id: string,
  details: unknown = {},
) {
  await t.query(
    "insert into admin_audit_logs(actor_id,action,entity,record_id,details) values($1,$2,$3,$4,$5)",
    [user, action, entity, id, JSON.stringify(details)],
  );
}
export async function adminAction(
  actor: string,
  input: Record<string, unknown>,
) {
  const mod = String(input.module),
    spec = Object.hasOwn(modules, mod) ? modules[mod] : null;
  insist(spec, "Unknown admin module.");
  const id = input.id ? uuid.parse(input.id) : null;
  await (
    await db()
  ).transaction(async (t) => {
    if (mod === "inventory" && id) {
      const delta = z.coerce
        .number()
        .int()
        .min(-100000)
        .max(100000)
        .parse(input.delta);
      const reason = short.parse(input.reason);
      const [inv] = await t.query<{ variant_id: string }>(
        "update inventory set quantity=quantity+$1 where id=$2 and quantity+$1>=reserved returning variant_id",
        [delta, id],
      );
      insist(inv, "Stock cannot fall below existing reservations.");
      await t.query(
        "insert into inventory_movements(variant_id,delta,reason) values($1,$2,$3)",
        [inv.variant_id, delta, reason],
      );
      await audit(t, actor, "adjust", mod, id, { delta, reason });
      return;
    }
    if (mod === "orders" && id) {
      const [o] = await t.query<{ status: string; email: string }>(
        "select status,email from orders where id=$1 for update",
        [id],
      );
      insist(o, "Order unavailable.");
      const next = String(input.status),
        idx = (lifecycle as readonly string[]).indexOf(o.status);
      if (next === "Cancelled") {
        insist(idx >= 0 && idx < 6, "This order cannot be cancelled.");
        await release(t, id, "Cancelled");
      } else {
        insist(
          idx >= 1 && idx <= 5 && lifecycle[idx + 1] === next,
          "Choose the next fulfilment stage.",
        );
        await t.query("update orders set status=$1 where id=$2", [next, id]);
        await t.query(
          "insert into order_status_history(order_id,status) values($1,$2)",
          [id, next],
        );
      }
      await queueMail(
        t,
        o.email,
        next === "Cancelled"
          ? "cancel"
          : next === "Delivered"
            ? "delivered"
            : "status",
        "Order " + id + " is now " + next + ".",
      );
      await audit(t, actor, "status", mod, id, { next });
      return;
    }
    if (mod === "subscriptions" && id) {
      const action = z
        .enum([
          "pause deliveries",
          "resume deliveries",
          "cancel",
          "decline request",
        ])
        .parse(input.action);
      const [s] = await t.query<{
        billing: string;
        provider_id: string;
        status: string;
      }>("select * from subscriptions where id=$1 for update", [id]);
      insist(
        s && ["active", "paused"].includes(s.status),
        "Plan is unavailable.",
      );
      if (action === "cancel" && s.billing === "recurring") {
        insist(s.provider_id, "Missing provider reference.");
        await razor("subscriptions/" + s.provider_id + "/cancel", {
          cancel_at_cycle_end: 0,
        });
      }
      const status =
        action === "pause deliveries"
          ? "paused"
          : action === "resume deliveries"
            ? "active"
            : action === "cancel"
              ? "cancelled"
              : s.status;
      await t.query(
        "update subscriptions set status=$1,request=null where id=$2",
        [status, id],
      );
      if (action !== "decline request")
        await t.query(
          "update subscription_deliveries set status=$1 where subscription_id=$2 and scheduled>=current_date and status in ('Paused','Scheduled')",
          [
            status === "paused"
              ? "Paused"
              : status === "cancelled"
                ? "Cancelled"
                : "Scheduled",
            id,
          ],
        );
      await audit(t, actor, action, mod, id);
      return;
    }
    insist(id || spec.create, "Creation is unavailable for this module.");
    const keys = Object.keys(spec.fields);
    insist(keys.length, "This record is read only.");
    const vals = keys.map((k) => value(spec.fields[k], input[k]));
    if (mod === "settings" && id) {
      const [setting] = await t.query(
        "select key from site_settings where id=$1",
        [id],
      );
      const parsed = JSON.parse(String(vals[0]));
      if (setting?.key === "launch_approved") z.boolean().parse(parsed);
      if (setting?.key === "policy_content")
        z.record(
          z.enum([
            "privacy-policy",
            "terms-and-conditions",
            "shipping-policy",
            "refund-policy",
          ]),
          z.object({
            approved: z.boolean(),
            paragraphs: z.array(z.string().min(1).max(4000)).min(1).max(30),
          }),
        ).parse(parsed);
      if (setting?.key === "tax_bps")
        z.number().int().min(0).max(10000).parse(parsed);
      if (setting?.key === "support_note") short.parse(parsed);
      if (setting?.key === "faq")
        z.array(z.tuple([short, z.string().min(1).max(900)]))
          .max(25)
          .parse(parsed);
    }
    const [saved] = id
      ? await t.query<{ id: string }>(
          `update ${spec.table} set ${keys.map((k, i) => '"' + k + '"=$' + (i + 1)).join(",")} where id=$${keys.length + 1} returning id`,
          [...vals, id],
        )
      : await t.query<{ id: string }>(
          `insert into ${spec.table}(${keys.map((k) => '"' + k + '"')}) values(${keys.map((_, i) => "$" + (i + 1))}) returning id`,
          vals,
        );
    insist(saved, "Record unavailable.");
    if (mod === "variants" && !id)
      await t.query("insert into inventory(variant_id,quantity) values($1,0)", [
        saved.id,
      ]);
    await audit(t, actor, id ? "update" : "create", mod, saved.id);
  });
}
