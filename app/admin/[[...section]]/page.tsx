import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { one, rows } from "@/lib/db";
import { modules } from "@/lib/admin-schema";
import { Crumbs, Title } from "@/components/common";
import { Editor, Upload, type PickList } from "@/components/admin-editor";
import { ActionForm } from "@/components/forms";
import { money, lifecycle } from "@/lib/types";
export const metadata = {
  title: "Farm administration",
  robots: { index: false, follow: false },
};
function human(k: string) {
  return k.replaceAll("_", " ");
}
function readable(v: unknown) {
  if (v === null || v === undefined) return "—";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
type Props = {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<Record<string, string | undefined>>;
};
async function Overview({ days }: { days: number }) {
  const [m, chart, txn, enquiries] = await Promise.all([
    one<{
      revenue: number;
      orders: number;
      subs: number;
      customers: number;
      pending: number;
      stock: number;
    }>(
      `select (select coalesce(sum(amount),0) from payments where status='captured')-(select coalesce(sum(amount),0) from refunds where status='processed') revenue,(select count(*) from orders) orders,(select count(*) from subscriptions where status='active') subs,(select count(*) from profiles) customers,(select count(*) from orders where status='Pending Payment') pending,(select count(*) from inventory where quantity-reserved<5) stock`,
    ),
    rows<{ day: string; orders: number; revenue: number }>(
      `select g::date::text as "day",(select count(*)::int from orders o where (o.created_at at time zone 'Asia/Kolkata')::date=g::date) orders,(select coalesce(sum(amount),0)::bigint from payments p where status='captured' and (p.created_at at time zone 'Asia/Kolkata')::date=g::date) revenue from generate_series((now() at time zone 'Asia/Kolkata')::date-$1::int+1,(now() at time zone 'Asia/Kolkata')::date,interval '1 day') g order by g`,
      [days],
    ),
    rows(
      "select status,amount,created_at from payments order by created_at desc limit 5",
    ),
    rows(
      "select name,status,created_at from (select name,status,created_at from bulk_enquiries union all select name,status,created_at from contact_enquiries union all select name,status,created_at from workshop_enquiries) e order by created_at desc limit 5",
    ),
  ]);
  return (
    <>
      <div className="dashboard-grid">
        {[
          ["Net captured revenue", money(Number(m.revenue))],
          ["Orders", m.orders],
          ["Active subscriptions", m.subs],
          ["Customers", m.customers],
          ["Pending payments", m.pending],
          ["Low-stock packs", m.stock],
        ].map(([t, v]) => (
          <div key={String(t)} className="metric">
            <small>{t}</small>
            <b>{String(v)}</b>
          </div>
        ))}
      </div>
      <div className="panel">
        <h3>Sales activity</h3>
        <nav className="chips">
          {[7, 30, 90].map((d) => (
            <Link
              key={d}
              href={"/admin?days=" + d}
              className={"chip " + (d === days ? "active" : "")}
            >
              {d} days
            </Link>
          ))}
        </nav>
        {(["orders", "revenue"] as const).map((k) => {
          const max = Math.max(1, ...chart.map((c) => Number(c[k])));
          return (
            <div key={k}>
              <b>{k === "orders" ? "Orders" : "Captured revenue"}</b>
              <div className="bars" aria-label={k + " over " + days + " days"}>
                {chart.map((c) => (
                  <div
                    key={c.day}
                    style={{
                      height: Math.max(1, (100 * Number(c[k])) / max) + "px",
                    }}
                    title={
                      c.day +
                      " · " +
                      (k === "orders" ? c.orders : money(Number(c.revenue)))
                    }
                  />
                ))}
              </div>
            </div>
          );
        })}
        <details className="record">
          <summary>View chart data</summary>
          <table>
            <thead>
              <tr>
                <th>Date (IST)</th>
                <th>Orders</th>
                <th>Captured revenue</th>
              </tr>
            </thead>
            <tbody>
              {chart.map((c) => (
                <tr key={c.day}>
                  <td>{c.day}</td>
                  <td>{c.orders}</td>
                  <td>{money(Number(c.revenue))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
      <div className="two subsection">
        {[
          ["Recent transactions", txn],
          ["Recent enquiries", enquiries],
        ].map(([name, list]) => (
          <div className="panel" key={String(name)}>
            <h3>{String(name)}</h3>
            {(list as typeof txn).length ? (
              (list as typeof txn).map((r, i) => (
                <p key={i}>
                  {r.name ? String(r.name) : money(Number(r.amount))} ·{" "}
                  {String(r.status)}
                </p>
              ))
            ) : (
              <p>No records yet.</p>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
export default async function Admin({ params, searchParams }: Props) {
  const parts = (await params).section || [],
    tab = parts[0] || "",
    q = await searchParams,
    u = await currentUser();
  if (!u) redirect("/login?next=/admin");
  if (!u.admin)
    return (
      <div className="wrap section">
        <Title title="Administrator access required" />
        <Link href="/account" className="button outline">
          Back to my account
        </Link>
      </div>
    );
  if (parts.length > 1 || (tab && !Object.hasOwn(modules, tab))) notFound();
  const spec = modules[tab],
    page = Math.max(1, Number.parseInt(q.page || "1") || 1),
    term = (q.q || "").slice(0, 100);
  const list = spec
    ? await rows(
        `select d.*${tab === "inventory" ? ",v.sku,v.pack,d.quantity-d.reserved available" : ""} from ${spec.table} d ${tab === "inventory" ? "join product_variants v on v.id=d.variant_id" : ""} where (to_jsonb(d)::text ilike $1 ${tab === "inventory" ? "or v.sku ilike $1" : ""}) order by d.created_at desc,d.id limit 31 offset $2`,
        ["%" + term + "%", (page - 1) * 30],
      )
    : [];
  const picks: PickList = {};
  if (spec)
    for (const table of ["categories", "products", "blog_categories"])
      if (
        Object.values(spec.fields).some(
          (v) => v.replace("optional-", "") === table,
        )
      )
        picks[table] = await rows<{ id: string; name: string }>(
          `select id,name from ${table} order by name`,
        );
  return (
    <div className="wrap page">
      <Crumbs parts={[["Administration", "/admin"]]} />
      <Title
        eyebrow="FARM ADMINISTRATION"
        title={spec?.title || "Farm overview"}
      />
      <div className="account-layout">
        <nav className="sidenav" aria-label="Admin modules">
          <Link href="/admin" className={!tab ? "active" : ""}>
            Overview
          </Link>
          {Object.entries(modules).map(([k, v]) => (
            <Link
              href={"/admin/" + k}
              key={k}
              className={k === tab ? "active" : ""}
            >
              {v.title}
            </Link>
          ))}
          <Link href="/account">Customer account</Link>
        </nav>
        <div>
          {!spec ? (
            <Overview
              days={[7, 30, 90].includes(Number(q.days)) ? Number(q.days) : 7}
            />
          ) : (
            <>
              <form className="filters">
                <label>
                  Search {spec.title.toLowerCase()}
                  <input
                    name="q"
                    defaultValue={term}
                    placeholder="Name, reference or status"
                  />
                </label>
                <button className="button outline">Search</button>
                {tab === "orders" && (
                  <a
                    className="text-link"
                    href={"/api/admin/export?q=" + encodeURIComponent(term)}
                  >
                    Export matching orders
                  </a>
                )}
              </form>
              {spec.create && (
                <details className="record">
                  <summary>Create new record</summary>
                  <Editor module={tab} spec={spec} picks={picks} />
                </details>
              )}
              {!list.length && <p className="empty">No matching records.</p>}
              {list.slice(0, 30).map((r) => (
                <details className="record" key={String(r.id)}>
                  <summary>
                    {readable(r[spec.label])}{" "}
                    {tab === "orders"
                      ? "· " +
                        readable(r.status) +
                        " · " +
                        money(Number(r.total))
                      : tab === "inventory"
                        ? "· " + r.available + " available"
                        : tab === "products"
                          ? "· " + r.sku
                          : tab === "subscriptions"
                            ? "· " + (r.request || "No request")
                            : ""}
                  </summary>
                  <small>{String(r.id)}</small>
                  <div className="scroll">
                    <table>
                      <tbody>
                        {Object.entries(r)
                          .filter(
                            ([k]) =>
                              !["tracking_hash", "request_id", "id"].includes(
                                k,
                              ),
                          )
                          .map(([k, v]) => (
                            <tr key={k}>
                              <th>{human(k)}</th>
                              <td>{readable(v)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  {!!Object.keys(spec.fields).length && (
                    <Editor
                      module={tab}
                      spec={spec}
                      record={JSON.parse(JSON.stringify(r))}
                      picks={picks}
                    />
                  )}
                  {tab === "products" && (
                    <>
                      <Upload id={String(r.id)} />
                      <Link href="/admin/variants" className="text-link">
                        Manage packs and prices →
                      </Link>
                    </>
                  )}
                  {tab === "inventory" && (
                    <ActionForm
                      op="admin"
                      extra={{ module: tab, id: r.id }}
                      fields={[
                        {
                          name: "delta",
                          label: "Stock adjustment (+/−)",
                          type: "number",
                        },
                        { name: "reason", label: "Reason" },
                      ]}
                      button="Adjust stock"
                      refresh
                    />
                  )}
                  {tab === "orders" && (
                    <OrderAdmin id={String(r.id)} status={String(r.status)} />
                  )}
                  {tab === "subscriptions" &&
                    ["active", "paused"].includes(String(r.status)) && (
                      <ActionForm
                        op="admin"
                        extra={{ module: tab, id: r.id }}
                        fields={[
                          {
                            name: "action",
                            label: "Subscription action",
                            options: [
                              "pause deliveries",
                              "resume deliveries",
                              "cancel",
                              "decline request",
                            ],
                          },
                        ]}
                        button="Apply action"
                        refresh
                      />
                    )}
                </details>
              ))}
              <nav className="pager">
                {page > 1 && (
                  <Link
                    href={
                      "?q=" + encodeURIComponent(term) + "&page=" + (page - 1)
                    }
                  >
                    Previous
                  </Link>
                )}
                {list.length > 30 && (
                  <Link
                    href={
                      "?q=" + encodeURIComponent(term) + "&page=" + (page + 1)
                    }
                  >
                    Next
                  </Link>
                )}
              </nav>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
async function OrderAdmin({ id, status }: { id: string; status: string }) {
  const lines = await rows(
    "select name,pack,quantity,price from order_items where order_id=$1",
    [id],
  );
  const idx = lifecycle.indexOf(status as (typeof lifecycle)[number]);
  const options = [
    ...(idx >= 1 && idx <= 5 ? [lifecycle[idx + 1]] : []),
    ...(idx >= 0 && idx < 6 ? ["Cancelled"] : []),
  ];
  return (
    <>
      <h4>Order items</h4>
      {lines.map((l, i) => (
        <p key={i}>
          {String(l.name)} · {String(l.pack)} × {Number(l.quantity)} ·{" "}
          {money(Number(l.price))}
        </p>
      ))}
      {options.length > 0 && (
        <ActionForm
          op="admin"
          extra={{ module: "orders", id }}
          fields={[{ name: "status", label: "Next status", options }]}
          button="Update order"
          refresh
        />
      )}
    </>
  );
}
