import { products } from "./catalog";
import { rows, one } from "./db";
import { faq } from "@/components/common";
export async function allPacks() {
  const [ps, vs] = await Promise.all([
    products(),
    rows<{
      variant_id: string;
      product_id: string;
      pack: string;
      price: number;
      available: number;
    }>(
      "select v.id variant_id,v.product_id,v.pack,coalesce(v.sale_price,v.price) price,i.quantity-i.reserved available from product_variants v join inventory i on i.variant_id=v.id",
    ),
  ]);
  return ps.flatMap((p) =>
    vs.filter((v) => v.product_id === p.id).map((v) => ({ ...p, ...v })),
  );
}
export async function faqContent() {
  const setting = await one<{ value: string[][] }>(
    "select value from site_settings where key='faq'",
  );
  return setting?.value || faq;
}
