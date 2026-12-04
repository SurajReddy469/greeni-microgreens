import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";
import { Header, WhatsApp } from "@/components/shell";
import { Footer } from "@/components/common";
import { currentUser } from "@/lib/auth";
import { demo, env } from "@/lib/env";
const sans = localFont({
  src: "./fonts/dm-sans-normal.woff2",
  variable: "--font-body",
  weight: "100 1000",
  display: "swap",
});
const serif = localFont({
  src: [
    {
      path: "./fonts/playfair-display-normal.woff2",
      weight: "400 900",
      style: "normal",
    },
    {
      path: "./fonts/playfair-display-italic.woff2",
      weight: "400 900",
      style: "italic",
    },
  ],
  variable: "--font-heading",
  display: "swap",
});
export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: {
    default: "Greeni Microgreens | Fresh microgreens in Hyderabad",
    template: "%s | Greeni Microgreens",
  },
  description:
    "Discover microgreens, seeds, growing kits and subscription deliveries from Greeni in Hyderabad.",
  openGraph: { siteName: "Greeni Microgreens", images: ["/images/hero.webp"] },
  robots: demo ? { index: false, follow: false } : undefined,
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
};
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const u = await currentUser(),
    ga = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  return (
    <html lang="en" className={sans.variable + " " + serif.variable}>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Header userId={u?.id} />
        <main id="main">{children}</main>
        <Footer />
        <WhatsApp />
        {!demo && ga && /^G-[A-Z0-9]+$/.test(ga) && (
          <>
            <Script
              src={"https://www.googletagmanager.com/gtag/js?id=" + ga}
              strategy="afterInteractive"
            />
            <Script
              id="ga"
              strategy="afterInteractive"
            >{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga}',{send_page_view:true});`}</Script>
          </>
        )}
      </body>
    </html>
  );
}
