import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { rows } from "@/lib/db";
import { Crumbs, Title } from "@/components/common";
import { ActionForm, type Field } from "@/components/forms";
import { OrderView } from "@/components/order";
import { money, type Address } from "@/lib/types";
const tabs = [
  ["", "Overview"],
  ["orders", "Order history"],
  ["subscriptions", "Subscriptions"],
  ["addresses", "Saved addresses"],
  ["profile", "Profile settings"],
  ["reviews", "My reviews"],
];
export const metadata = {
  title: "My account",
  robots: { index: false, follow: false },
};
const addrFields = (a?: Address, label?: string): Field[] => [
  { name: "label", label: "Address label", value: label },
  { name: "name", label: "Recipient name", value: a?.name },
  { name: "phone", type: "tel", label: "Mobile number", value: a?.phone },
  { name: "line", label: "Street address", value: a?.line },
  { name: "city", label: "City", value: a?.city || "Hyderabad" },
  { name: "pin", label: "PIN code", value: a?.pin },
  {
    name: "instructions",
    label: "Delivery notes (optional)",
    required: false,
    value: a?.instructions,
  },
];
export default async function Account({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const parts = (await params).section || [],
    tab = parts[0] || "",
    id = parts[1];
  const u = await currentUser();
  if (!u) redirect("/login?next=/account" + (tab ? "/" + tab : ""));
  if (
    !tabs.some(([s]) => s === tab) ||
    parts.length > 2 ||
    (id && (tab !== "orders" || !/^([0-9a-f-]{36})$/i.test(id)))
  )
    notFound();
  const [orders, subs, deliveries, addresses, reviews, payments, profile] =
    await Promise.all([
      rows<{
        id: string;
        total: number;
        status: string;
        created_at: string;
        cancellation_requested: boolean;
      }>("select * from orders where user_id=$1 order by created_at desc", [
        u.id,
      ]),
      rows<{
        id: string;
        name: string;
        slug: string;
        status: string;
        billing: string;
        request: string;
        next_renewal: string;
      }>(
        "select s.*,p.slug,s.plan_snapshot->>'name' name from subscriptions s join subscription_plans p on p.id=s.plan_id where user_id=$1 order by s.created_at desc",
        [u.id],
      ),
      rows<{ scheduled: string; status: string; name: string }>(
        "select d.scheduled::text,d.status,s.plan_snapshot->>'name' name from subscription_deliveries d join subscriptions s on s.id=d.subscription_id where s.user_id=$1 and scheduled>=current_date order by scheduled",
        [u.id],
      ),
      rows<{ id: string; label: string; address: Address }>(
        "select * from addresses where user_id=$1 order by created_at desc",
        [u.id],
      ),
      rows<{
        id: string;
        product_id: string;
        name: string;
        rating: number;
        body: string;
        approved: boolean;
      }>(
        "select r.*,p.name from reviews r join products p on p.id=r.product_id where user_id=$1",
        [u.id],
      ),
      rows<{ amount: number; status: string; created_at: string }>(
        "select p.* from payments p join orders o on o.id=p.order_id where o.user_id=$1 order by p.created_at desc",
        [u.id],
      ),
      rows<{ phone: string }>("select phone from profiles where id=$1", [u.id]),
    ]);
  if (id && !orders.some((o) => o.id === id)) notFound();
  const orderList = (overview = false) => (
    <div className="panel">
      <h3>{overview ? "Recent orders" : "Order history"}</h3>
      {orders.length ? (
        (overview ? orders.slice(0, 3) : orders).map((o) => (
          <div className="record" key={o.id}>
            <small>
              {new Date(o.created_at).toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}
            </small>
            <p>
              {o.status} · {money(o.total)}
            </p>
            <Link className="text-link" href={"/account/orders/" + o.id}>
              View order {o.id.slice(0, 8)} →
            </Link>
          </div>
        ))
      ) : (
        <p>
          You haven’t placed an order yet.{" "}
          <Link className="text-link" href="/shop">
            Explore the shop →
          </Link>
        </p>
      )}
    </div>
  );
  return (
    <div className="wrap page">
      <Crumbs parts={[["My account", "/account"]]} />
      <Title
        title={
          tab
            ? tabs.find(([v]) => v === tab)?.[1] || "My account"
            : "Welcome" + (u.name ? ", " + u.name : " back")
        }
      />
      <div className="account-layout">
        <nav className="sidenav">
          {tabs.map(([path, n]) => (
            <Link
              key={path}
              className={tab === path ? "active" : ""}
              href={"/account" + (path ? "/" + path : "")}
            >
              {n}
            </Link>
          ))}
          {u.admin && <Link href="/admin">Admin dashboard</Link>}
          <ActionForm op="logout" button="Sign out" to="/login" />
        </nav>
        <div>
          {!tab && (
            <>
              <div className="dashboard-grid">
                {[
                  ["Orders", orders.length],
                  [
                    "Active plans",
                    subs.filter((s) => s.status === "active").length,
                  ],
                  ["Saved addresses", addresses.length],
                ].map(([n, v]) => (
                  <div className="metric" key={n}>
                    <small>{n}</small>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
              {orderList(true)}
            </>
          )}
          {tab === "orders" &&
            (id ? (
              <>
                <OrderView user={u.id} id={id} />
                {orders.some(
                  (o) =>
                    o.id === id &&
                    [
                      "Payment Confirmed",
                      "Order Confirmed",
                      "Preparing",
                      "Packed",
                    ].includes(o.status),
                ) && (
                  <div className="panel">
                    <ActionForm
                      op="cancel-request"
                      extra={{ id }}
                      button="Request cancellation"
                      success="Cancellation request saved."
                      refresh
                    />
                  </div>
                )}
              </>
            ) : (
              orderList()
            ))}
          {tab === "subscriptions" && (
            <div className="panel">
              <h3>Your plans</h3>
              {subs.length ? (
                subs.map((s) => (
                  <div key={s.id} className="record">
                    <b>{s.name}</b>
                    <p>
                      {s.status} · {s.billing} billing
                    </p>
                    {s.next_renewal && (
                      <p>Next renewal: {String(s.next_renewal).slice(0, 10)}</p>
                    )}
                    {s.request && <p>Request pending: {s.request}</p>}
                    {["active", "paused"].includes(s.status) && (
                      <>
                        <ActionForm
                          op="subscription-request"
                          extra={{ id: s.id }}
                          fields={[
                            {
                              name: "action",
                              label: "Management request",
                              options: [
                                s.status === "paused"
                                  ? "resume deliveries"
                                  : "pause deliveries",
                                "cancel",
                              ],
                            },
                          ]}
                          button="Submit request"
                          refresh
                        />
                        <small>
                          Pausing deliveries leaves recurring billing active.
                        </small>
                        {s.billing === "manual" && s.status === "active" && (
                          <p>
                            <Link
                              href={
                                "/subscriptions/" + s.slug + "?renew=" + s.id
                              }
                              className="text-link"
                            >
                              Renew manually →
                            </Link>
                          </p>
                        )}
                      </>
                    )}
                  </div>
                ))
              ) : (
                <Link className="text-link" href="/subscriptions">
                  Explore subscription plans →
                </Link>
              )}
            </div>
          )}
          {(!tab || tab === "subscriptions") && (
            <div className="panel">
              <h3>Upcoming deliveries</h3>
              {deliveries.length ? (
                deliveries.map((v, i) => (
                  <p key={i}>
                    {v.scheduled} · {v.name} · {v.status}
                  </p>
                ))
              ) : (
                <p>No scheduled deliveries.</p>
              )}
            </div>
          )}
          {(tab === "subscriptions" || tab === "orders") && !id && (
            <div className="panel">
              <h3>Payment history</h3>
              {payments.length ? (
                payments.map((v, i) => (
                  <p key={i}>
                    {new Date(v.created_at).toLocaleDateString("en-IN")} ·{" "}
                    {money(v.amount)} · {v.status}
                  </p>
                ))
              ) : (
                <p>No payment records yet.</p>
              )}
            </div>
          )}
          {tab === "profile" && (
            <div className="panel">
              <p>{u.email}</p>
              <ActionForm
                op="profile"
                fields={[
                  { name: "name", label: "Name", value: u.name },
                  {
                    name: "phone",
                    type: "tel",
                    label: "Mobile number (optional)",
                    value: profile[0]?.phone,
                    required: false,
                  },
                ]}
                button="Save profile"
                refresh
              />
            </div>
          )}
          {tab === "addresses" && (
            <div className="panel">
              {addresses.map((x) => (
                <details className="record" key={x.id}>
                  <summary>
                    {x.label} · {x.address.pin}
                  </summary>
                  <ActionForm
                    op="address"
                    extra={{ id: x.id }}
                    fields={addrFields(x.address, x.label)}
                    button="Update address"
                    refresh
                  />
                  <ActionForm
                    op="remove-address"
                    button="Remove address"
                    extra={{ id: x.id }}
                    refresh
                  />
                </details>
              ))}
              <h3>Add an address</h3>
              <ActionForm
                op="address"
                fields={addrFields()}
                button="Save address"
                refresh
              />
            </div>
          )}
          {tab === "reviews" && (
            <div className="panel">
              {reviews.length ? (
                reviews.map((v) => (
                  <details key={v.id} className="record">
                    <summary>
                      {v.name} · {v.rating}/5 ·{" "}
                      {v.approved ? "Published" : "In moderation"}
                    </summary>
                    <ActionForm
                      op="review"
                      extra={{ product_id: v.product_id }}
                      fields={[
                        {
                          name: "rating",
                          label: "Rating",
                          options: ["5", "4", "3", "2", "1"],
                          value: String(v.rating),
                        },
                        {
                          name: "body",
                          label: "Review",
                          type: "textarea",
                          value: v.body,
                        },
                      ]}
                      refresh
                      button="Update review"
                    />
                    <ActionForm
                      op="remove-review"
                      extra={{ id: v.id }}
                      button="Remove review"
                      refresh
                    />
                  </details>
                ))
              ) : (
                <p>
                  Your product reviews will appear here after a verified
                  purchase.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
