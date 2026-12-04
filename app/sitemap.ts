import type { MetadataRoute } from "next";
import { products, plans, articles } from "@/lib/catalog";
import { env } from "@/lib/env";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [p, s, a] = await Promise.all([products(), plans(), articles()]);
  return [
    "/",
    "/about",
    "/shop",
    "/subscriptions",
    "/workshops",
    "/bulk-orders",
    "/blog",
    "/contact",
    "/faq",
    "/privacy-policy",
    "/terms-and-conditions",
    "/shipping-policy",
    "/refund-policy",
    ...p.map((v) => "/shop/" + v.slug),
    ...s.map((v) => "/subscriptions/" + v.slug),
    ...a.map((v) => "/blog/" + v.slug),
  ].map((url) => ({ url: env.NEXT_PUBLIC_SITE_URL + url }));
}
