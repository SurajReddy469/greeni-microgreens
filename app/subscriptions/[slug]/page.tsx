import Link from "next/link";
import { notFound } from "next/navigation";
import { plans } from "@/lib/catalog";
import { currentUser } from "@/lib/auth";
import { rows, one } from "@/lib/db";
import { demo, gateway, local } from "@/lib/env";
import { Shopping } from "@/components/checkout";
import { Crumbs, Title } from "@/components/common";
import { money, type Address } from "@/lib/types";
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ renew?: string }>;
};
async function get(slug: string) {
  const p = (await plans()).find((p) => p.slug === slug);
  if (!p) notFound();
  return p;
}
export async function generateMetadata({ params }: Props) {
  const p = await get((await params).slug);
  return {
    title: p.name,
    description: p.description,
    alternates: { canonical: "/subscriptions/" + p.slug },
  };
}
export default async function PlanPage({ params, searchParams }: Props) {
  const p = await get((await params).slug),
    q = await searchParams,
    u = await currentUser(),
    a = u
      ? await rows<{ id: string; label: string; address: Address }>(
          "select * from addresses where user_id=$1",
          [u.id],
        )
      : [];
  const renewal =
    q.renew && u && /^[\da-f-]{36}$/i.test(q.renew)
      ? await one<{ id: string; next_renewal: string }>(
          "select id,next_renewal::text from subscriptions where id=$1 and user_id=$2 and plan_id=$3",
          [q.renew, u.id, p.id],
        )
      : null;
  return (
    <div className="wrap page">
      <Crumbs
        parts={[
          ["Subscriptions", "/subscriptions"],
          [p.name, "/subscriptions/" + p.slug],
        ]}
      />
      <Title
        title={p.name}
        eyebrow="GREENS ON REPEAT"
        lead={p.description + " · " + money(p.price) + "/month"}
      />
      <p>
        {p.benefits} · {p.packs} pack(s) per delivery · {p.days}-day cycle.
      </p>
      <p>
        Delivery pauses can be requested from your account. Recurring billing
        continues during a delivery pause.
      </p>
      <div className="subsection" id="choose">
        {u ? (
          <Shopping
            checkout
            catalog={[]}
            user={u}
            addresses={a}
            plan={p}
            demo={demo}
            localPayment={local && !gateway}
            renewId={renewal?.id}
            renewDate={renewal?.next_renewal}
            recurring={
              !!(p as typeof p & { provider_plan?: string }).provider_plan &&
              process.env.ENABLE_RECURRING === "true"
            }
          />
        ) : (
          <div className="panel">
            <h3>Choose your delivery schedule</h3>
            <p>
              Sign in to select an address, choose a start date and manage your
              subscription.
            </p>
            <Link
              href={"/login?next=/subscriptions/" + p.slug}
              className="button primary"
            >
              Sign in to subscribe
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
