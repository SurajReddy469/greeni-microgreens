import type { MetadataRoute } from "next";
import { demo, env } from "@/lib/env";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: demo
        ? "/"
        : [
            "/admin",
            "/account",
            "/api",
            "/cart",
            "/checkout",
            "/order-",
            "/login",
            "/register",
            "/forgot-password",
            "/reset-password",
            "/auth/",
          ],
    },
    sitemap: env.NEXT_PUBLIC_SITE_URL + "/sitemap.xml",
  };
}
