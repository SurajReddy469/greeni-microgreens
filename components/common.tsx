import { env } from "@/lib/env";
import { JsonLd } from "./seo";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronRight, Leaf } from "lucide-react";
import type { Article, Plan, Product } from "@/lib/types";
import { money } from "@/lib/types";
import { QuickAdd } from "./product-actions";
export function Crumbs({ parts }: { parts: [string, string][] }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [["Home", "/"], ...parts].map(([name, path], i) => ({
            "@type": "ListItem",
            position: i + 1,
            name,
            item: env.NEXT_PUBLIC_SITE_URL + path,
          })),
        }}
      />
      <Link href="/">Home</Link>
      {parts.map(([n, h]) => (
        <span key={h}>
          <ChevronRight size={13} />
          <Link href={h}>{n}</Link>
        </span>
      ))}
    </nav>
  );
}
export function Title({
  title,
  lead,
  eyebrow,
}: {
  title: string;
  lead?: string;
  eyebrow?: string;
}) {
  return (
    <div className="page-title">
      {eyebrow && (
        <div className="kicker">
          <Leaf size={14} />
          {eyebrow}
        </div>
      )}
      <h1>{title}</h1>
      {lead && <p>{lead}</p>}
    </div>
  );
}
export function SectionHead({
  title,
  href,
  cta,
  kicker,
}: {
  title: string;
  href?: string;
  cta?: string;
  kicker?: string;
}) {
  return (
    <div className="section-head">
      <div>
        {kicker && <div className="kicker">{kicker}</div>}
        <h2>{title}</h2>
      </div>
      {href && (
        <Link className="text-link" href={href}>
          {cta}
          <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}
export function ProductCard({ p }: { p: Product }) {
  return (
    <article className="product-card">
      <Link href={"/shop/" + p.slug} className="photo">
        <Image
          src={p.image || "/images/fresh.webp"}
          alt={p.name + " · illustrative product photograph"}
          fill
          sizes="(max-width:640px) 48vw, 23vw"
        />
      </Link>
      <small>
        {p.category} · {p.pack}
      </small>
      <h3>
        <Link href={"/shop/" + p.slug}>{p.name}</Link>
      </h3>
      <div className="product-bottom">
        <strong>{money(p.price)}</strong>
        <QuickAdd p={p} />
      </div>
      <div className="product-meta">
        {p.available > 0 ? "Available" : "Sold out"}
        {p.demo ? " · Sample stock" : ""}{" "}
        <Link href={"/shop/" + p.slug}>View details</Link>
      </div>
    </article>
  );
}
export function PlanCards({ plans }: { plans: Plan[] }) {
  return (
    <div className="three">
      {plans.map((p) => (
        <article
          className={"plan-card " + (p.slug === "couple" ? "tinted" : "")}
          key={p.id}
        >
          <Leaf size={24} />
          <h3>{p.name}</h3>
          <p>{p.description}</p>
          <strong className="price">
            {money(p.price)}
            <small>/month</small>
          </strong>
          <p>
            {p.packs} {p.packs === 1 ? "pack" : "packs"} per delivery · {p.days}
            -day cycle
          </p>
          <div className="stack">
            <Link
              className="button primary"
              href={"/subscriptions/" + p.slug + "#choose"}
            >
              Subscribe now <ArrowRight size={15} />
            </Link>
            <Link className="text-link" href={"/subscriptions/" + p.slug}>
              View details
            </Link>
          </div>
          {p.demo && <small>Illustrative plan and pricing</small>}
        </article>
      ))}
    </div>
  );
}
export function ArticleCards({ articles }: { articles: Article[] }) {
  return (
    <div className="three">
      {articles.map((a) => (
        <article key={a.id}>
          <Link href={"/blog/" + a.slug} className="article-image">
            <Image
              fill
              src={a.image}
              alt={a.title}
              sizes="(max-width:640px) 90vw,30vw"
            />
          </Link>
          <small>{a.category}</small>
          <h3>
            <Link href={"/blog/" + a.slug}>{a.title}</Link>
          </h3>
          <p>{a.summary}</p>
          <Link className="text-link" href={"/blog/" + a.slug}>
            Read more <ArrowRight size={15} />
          </Link>
        </article>
      ))}
    </div>
  );
}
export const faq = [
  [
    "What are microgreens?",
    "Microgreens are young edible plants harvested just above the growing medium. Their tender stems and first leaves bring flavour and texture to meals.",
  ],
  [
    "How should I store microgreens?",
    "Keep fresh greens refrigerated and follow the storage and use-by guidance on your pack.",
  ],
  [
    "Where do you deliver?",
    "Enter your six-digit PIN on a product page or at checkout to see the current service area and delivery charge.",
  ],
  [
    "How do subscriptions work?",
    "Choose a plan, delivery frequency, address and start date. Your account shows your deliveries and renewal options.",
  ],
  [
    "Can I pause my subscription?",
    "Request a delivery pause in your account. Greeni will confirm the change. Delivery pauses leave recurring billing active unless a separate billing change is agreed.",
  ],
  [
    "Do you accept bulk orders?",
    "Yes. Send your varieties, quantity and delivery needs through the bulk enquiry form.",
  ],
  [
    "How can I contact customer support?",
    "Call or WhatsApp +91 8328288523, or email sushanthreddy737@gmail.com.",
  ],
];
export function FAQs({ items = faq }: { items?: string[][] }) {
  return (
    <div className="faqs">
      {items.map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
export function Footer() {
  return (
    <footer>
      <div className="wrap footer-grid">
        <div>
          <Image
            src="/logos/white.svg"
            width={160}
            height={48}
            alt="Greeni Microgreens"
          />
          <p>Fresh microgreens from our urban farm in Hyderabad, Telangana.</p>
          <a href="tel:+918328288523">+91 8328288523</a>
          <a href="mailto:sushanthreddy737@gmail.com">
            sushanthreddy737@gmail.com
          </a>
        </div>
        {[
          [
            "Shop",
            ["Fresh microgreens", "/shop?category=fresh-microgreens"],
            ["Seeds", "/shop?category=microgreen-seeds"],
            ["Growing kits", "/shop?category=diy-growing-kits"],
            ["Accessories", "/shop?category=farming-accessories"],
            ["Subscriptions", "/subscriptions"],
          ],
          [
            "Explore",
            ["About Greeni", "/about"],
            ["Workshops", "/workshops"],
            ["Bulk enquiries", "/bulk-orders"],
            ["Blog & recipes", "/blog"],
          ],
          [
            "Customer care",
            ["Contact", "/contact"],
            ["FAQs", "/faq"],
            ["Track an order", "/order-tracking"],
            ["My account", "/account"],
          ],
        ].map(([heading, ...links]) => (
          <div key={String(heading)}>
            <b>{heading}</b>
            {(links as string[][]).map(([n, h]) => (
              <Link key={h} href={h}>
                {n}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div className="wrap footer-base">
        <span>© {new Date().getFullYear()} Greeni Microgreens</span>
        <span>
          {[
            ["Privacy", "/privacy-policy"],
            ["Terms", "/terms-and-conditions"],
            ["Shipping", "/shipping-policy"],
            ["Refunds", "/refund-policy"],
          ].map(([n, h]) => (
            <Link key={h} href={h}>
              {n}
            </Link>
          ))}
        </span>
      </div>
    </footer>
  );
}
