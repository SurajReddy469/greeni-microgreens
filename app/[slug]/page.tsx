import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Phone, Mail, MessageCircle } from "lucide-react";
import { titles, policyCopy } from "@/lib/pages";
import {
  Crumbs,
  ArticleCards,
  FAQs,
  PlanCards,
  Title,
} from "@/components/common";
import { ActionForm, type Field } from "@/components/forms";
import { Shopping } from "@/components/checkout";
import { OrderView } from "@/components/order";
import { articles, plans } from "@/lib/catalog";
import { currentUser } from "@/lib/auth";
import { rows, one } from "@/lib/db";
import { demo, gateway, local } from "@/lib/env";
import { allPacks, faqContent } from "@/lib/public-data";
import type { Address } from "@/lib/types";
import { money } from "@/lib/types";
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};
const privateSlugs = [
  "cart",
  "checkout",
  "order-success",
  "order-tracking",
  "login",
  "register",
  "forgot-password",
  "reset-password",
];
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  if (!Object.hasOwn(titles, slug)) return {};
  return {
    title: titles[slug],
    description: titles[slug] + " from Greeni Microgreens in Hyderabad.",
    alternates: { canonical: "/" + slug },
    ...(privateSlugs.includes(slug)
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}
const contactFields: Field[] = [
  { name: "name", label: "Full name" },
  { name: "email", type: "email", label: "Email address" },
  {
    name: "phone",
    type: "tel",
    label: "Mobile number (optional)",
    required: false,
  },
];
const message: Field = {
  name: "message",
  label: "Your message",
  type: "textarea",
};
export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params,
    q = await searchParams;
  if (!Object.hasOwn(titles, slug)) notFound();
  let content,
    lead = "",
    eyebrow = "";
  if (slug === "shop") notFound();
  if (slug === "about") {
    eyebrow = "OUR URBAN FARM";
    lead = "Fresh leaves, grown close to home in Hyderabad.";
    content = (
      <div className="editorial">
        <div className="editorial-img">
          <Image
            src="/images/farm.webp"
            fill
            alt="Illustration of a microgreens growing space"
            sizes="50vw"
          />
        </div>
        <div className="prose">
          <h2>Why choose Greeni?</h2>
          <p>
            Greeni grows young edible greens for home kitchens and food
            businesses. Our range includes fresh harvests, seeds, growing kits
            and farming accessories.
          </p>
          <p>
            Our local urban farm brings a variety of greens to Hyderabad
            kitchens. We aim to reduce waste through planned harvests and
            reusable growing trays. Choose a one-off pack or a subscription with
            a delivery schedule that suits your household.
          </p>
          <Link className="text-link" href="/shop">
            Explore the farm shop <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    );
  }
  if (slug === "subscriptions") {
    lead =
      "Choose a harvest size for your household, then set your delivery schedule.";
    content = <PlanCards plans={await plans()} />;
  }
  if (slug === "blog") {
    eyebrow = "THE GREENI JOURNAL";
    lead = "Kitchen ideas, growing guides and notes from the farm.";
    content = <ArticleCards articles={await articles()} />;
  }
  if (slug === "faq") content = <FAQs items={await faqContent()} />;
  if (slug === "contact") {
    const setting = await one<{ value: string }>(
      "select value from site_settings where key='support_note'",
    );
    content = (
      <div className="two">
        <div className="prose">
          <h2>Talk to the farm</h2>
          <p>
            Opposite KL University, Hyderabad, Telangana.
            <br />
            Complete address pending confirmation.
          </p>
          <p>{setting?.value}</p>
          <div className="stack">
            <a className="text-link" href="tel:+918328288523">
              <Phone size={16} />
              +91 8328288523
            </a>
            <a className="text-link" href="https://wa.me/918328288523">
              <MessageCircle size={16} />
              WhatsApp
            </a>
          </div>
          <p>
            <a className="text-link" href="mailto:sushanthreddy737@gmail.com">
              <Mail size={16} />
              sushanthreddy737@gmail.com
            </a>
          </p>
        </div>
        <div className="panel">
          <h3>Send an enquiry</h3>
          <ActionForm
            op="contact"
            fields={[...contactFields, message]}
            button="Send message"
            success="Your enquiry has been received."
          />
        </div>
      </div>
    );
  }
  if (slug === "bulk-orders") {
    eyebrow = "FOR BUSINESSES";
    lead =
      "Tell us what your kitchen or organisation needs. We’ll review quantities, varieties and delivery options with you.";
    content = (
      <div className="two">
        <div className="cover">
          <Image
            fill
            src="/images/mixed.webp"
            alt="A mix of young greens for food service"
            sizes="50vw"
          />
        </div>
        <div className="panel">
          <h3>Request a quote</h3>
          <ActionForm
            op="bulk"
            fields={[
              ...contactFields.slice(0, 2),
              { name: "phone", label: "Phone number", type: "tel" },
              { name: "business", label: "Business name" },
              {
                name: "type",
                label: "Business type",
                options: [
                  "Restaurant",
                  "Hotel",
                  "Café",
                  "Nutrition practice",
                  "Grocery store",
                  "Corporate",
                  "Other",
                ],
              },
              { name: "location", label: "Location" },
              { name: "varieties", label: "Required varieties" },
              { name: "quantity", label: "Estimated quantity" },
              { name: "frequency", label: "Delivery frequency" },
              {
                name: "notes",
                label: "Additional requirements (optional)",
                type: "textarea",
                required: false,
              },
            ]}
            button="Request bulk quote"
            success="Your bulk enquiry has been saved."
          />
        </div>
      </div>
    );
  }
  if (slug === "workshops") {
    lead =
      "Learn how to sow, care for and harvest a small tray of microgreens.";
    const ws = await rows<{
      title: string;
      description: string;
      starts_at: string;
      price: number | null;
      capacity: number | null;
    }>(
      "select * from workshops where active and (starts_at is null or starts_at>=now()) order by starts_at nulls last",
    );
    content = (
      <div className="two">
        <div className="prose">
          <div className="cover">
            <Image
              src="/images/kit.webp"
              fill
              alt="Growing supplies for a home microgreens workshop"
              sizes="50vw"
            />
          </div>
          <h3>What you’ll explore</h3>
          <p>
            Seed selection, growing mediums, watering, light, harvesting and
            caring for your next tray. Share your experience level so we can
            help you choose a session.
          </p>
          <h3>Available sessions</h3>
          {ws.length ? (
            ws.map((w) => (
              <div className="record" key={w.title}>
                <b>{w.title}</b>
                <p>{w.description}</p>
                <small>
                  {w.starts_at
                    ? new Date(w.starts_at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      }) + " IST"
                    : "Schedule pending"}{" "}
                  {w.price !== null ? " · " + money(w.price) : ""}{" "}
                  {w.capacity !== null ? " · Capacity " + w.capacity : ""}
                </small>
              </div>
            ))
          ) : (
            <p>
              Dates are pending confirmation. Send an enquiry to hear about the
              next workshop.
            </p>
          )}
          <a href="https://wa.me/918328288523" className="text-link">
            Ask on WhatsApp ↗
          </a>
        </div>
        <div className="panel">
          <h3>Workshop enquiry</h3>
          <ActionForm
            op="workshop"
            fields={[
              ...contactFields,
              ...(ws.length
                ? [
                    {
                      name: "workshop",
                      label: "Session",
                      options: ws.map((w) => w.title),
                    },
                  ]
                : []),
              message,
            ]}
            button="Send enquiry"
            success="Your workshop enquiry has been received."
          />
        </div>
      </div>
    );
  }
  if (Object.hasOwn(policyCopy, slug)) {
    const setting = await one<{
      value: Record<string, { approved: boolean; paragraphs: string[] }>;
    }>("select value from site_settings where key='policy_content'");
    const policy = setting?.value?.[slug];
    content = (
      <div className="prose">
        {!policy?.approved && (
          <div className="notice">
            Draft for business review. Final policy approval is pending.
          </div>
        )}
        {(policy?.paragraphs || policyCopy[slug]).map((t) => (
          <p key={t}>{t}</p>
        ))}
        <Link className="text-link" href="/contact">
          Contact Greeni <ArrowRight size={14} />
        </Link>
      </div>
    );
  }
  if (slug === "cart" || slug === "checkout") {
    const [u, ps] = await Promise.all([currentUser(), allPacks()]);
    const addresses = u
      ? await rows<{ id: string; label: string; address: Address }>(
          "select * from addresses where user_id=$1",
          [u.id],
        )
      : [];
    content = (
      <Shopping
        checkout={slug === "checkout"}
        catalog={ps}
        user={u}
        addresses={addresses}
        demo={demo}
        localPayment={local && !gateway}
      />
    );
  }
  if (slug === "order-success")
    content = (
      <div className="panel narrow">
        <h3>Thank you for your order.</h3>
        <p>
          {q.mode === "local" && local
            ? "This is a development receipt. Check your account or private tracking link for the recorded status."
            : "Your tracking page shows the current payment and fulfilment status."}
        </p>
        {q.id && <p>Order reference: {q.id}</p>}
        <Link className="button primary" href="/order-tracking">
          Track your order
        </Link>
      </div>
    );
  if (slug === "order-tracking")
    content = q.token ? (
      <OrderView token={q.token} />
    ) : (
      <div className="panel narrow">
        <p>
          Enter your order reference and checkout email to receive a private
          tracking link.
        </p>
        <ActionForm
          op="track-link"
          fields={[
            { name: "id", label: "Order reference" },
            { name: "email", label: "Checkout email", type: "email" },
          ]}
          button="Email tracking link"
          success="If the details match, a private tracking email has been queued."
        />
      </div>
    );
  if (
    ["login", "register", "forgot-password", "reset-password"].includes(slug)
  ) {
    const reg = slug === "register",
      login = slug === "login",
      forgot = slug === "forgot-password",
      reset = slug === "reset-password";
    const next =
      q.next && /^\/(account|subscriptions|admin)(\/|$)/.test(q.next)
        ? q.next
        : "/account";
    content = (
      <div className="panel narrow">
        {q.expired && (
          <p className="notice">
            This authentication link has expired. Request a fresh link.
          </p>
        )}
        {q.verify ? (
          <ActionForm
            op="verify"
            extra={{ token: q.verify }}
            button="Verify my email"
            success="Email verified. You can sign in."
            to="/login"
          />
        ) : (
          <ActionForm
            key={slug}
            op={slug}
            fields={[
              ...(reg ? [{ name: "name", label: "Your name" }] : []),
              ...(!reset
                ? [{ name: "email", label: "Email address", type: "email" }]
                : []),
              ...(!forgot
                ? [
                    {
                      name: "password",
                      label: login
                        ? "Password"
                        : "Password (at least 10 characters)",
                      type: "password",
                    },
                  ]
                : []),
            ]}
            button={titles[slug]}
            extra={reset ? { token: q.token || "" } : {}}
            success={
              reg || forgot
                ? "Check your email for your secure link."
                : reset
                  ? "Password updated."
                  : "Signed in."
            }
            to={login ? next : reset ? "/login" : undefined}
          />
        )}
        <div className="chips">
          {login ? (
            <>
              <Link className="text-link" href="/register">
                Create an account
              </Link>
              <Link className="text-link" href="/forgot-password">
                Forgot password?
              </Link>
            </>
          ) : (
            <Link className="text-link" href="/login">
              Return to sign in
            </Link>
          )}
        </div>
        {local && (
          <small>
            Development email is recorded in the operator’s local email preview.
          </small>
        )}
      </div>
    );
  }
  return (
    <div className="wrap page">
      <Crumbs parts={[[titles[slug], "/" + slug]]} />
      <Title title={titles[slug]} eyebrow={eyebrow} lead={lead} />
      {content}
    </div>
  );
}
