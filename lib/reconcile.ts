import { db, rows } from "./db";
import { gateway } from "./env";
import { razor } from "./payments";
import { settle } from "./commerce";
export async function reconcilePending() {
  if (!gateway) return;
  const orders = await rows<{
    id: string;
    provider_order: string;
    total: number;
  }>(
    "select id,provider_order,total from orders where status='Pending Payment' and provider_order like 'order\\_%' and created_at<now()-interval '2 minutes' order by updated_at limit 30",
  );
  for (const o of orders) {
    try {
      const result = await razor(
        "orders/" + encodeURIComponent(o.provider_order) + "/payments",
      );
      const p = result.items?.find(
        (p) =>
          p.status === "captured" &&
          p.currency === "INR" &&
          p.amount === o.total &&
          p.order_id === o.provider_order,
      );
      if (p)
        await (await db()).transaction((t) => settle(t, o.id, p.id, p.amount));
    } catch {
      console.error("Payment reconciliation deferred for order", o.id);
    }
  }
}
