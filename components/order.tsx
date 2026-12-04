import { money, lifecycle } from "@/lib/types";
import { tracking } from "@/lib/commerce";
export async function OrderView({
  token = "",
  user = null,
  id,
}: {
  token?: string;
  user?: string | null;
  id?: string;
}) {
  let o;
  try {
    o = await tracking(token, user, id);
  } catch {
    return (
      <p className="notice">
        This order could not be opened. Request a fresh tracking link.
      </p>
    );
  }
  return (
    <div className="panel">
      <small>Order {String(o.id)}</small>
      <h2>{String(o.status)}</h2>
      {o.mode === "local-simulation" && (
        <p className="notice">Development order · simulated payment only</p>
      )}
      <p>{String(o.delivery_window)}</p>
      <div className="two subsection">
        <div>
          <h3>Order timeline</h3>
          <ol className="timeline">
            {o.history.map((h, i) => (
              <li key={i}>
                <b>{String(h.status)}</b>
                <br />
                <small>
                  {new Date(String(h.created_at)).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  IST
                </small>
              </li>
            ))}
          </ol>
          {!["Delivered", "Cancelled", "Refunded"].includes(
            String(o.status),
          ) && (
            <small>
              Next stage:{" "}
              {
                lifecycle[
                  lifecycle.indexOf(o.status as (typeof lifecycle)[number]) + 1
                ]
              }
            </small>
          )}
        </div>
        <div>
          <h3>Items</h3>
          {o.items.map((v, i) => (
            <p key={i}>
              {String(v.name)} · {String(v.pack)} × {Number(v.quantity)} ·{" "}
              {money(Number(v.price) * Number(v.quantity))}
            </p>
          ))}
          <p>
            <b>Total {money(Number(o.total))}</b>
          </p>
          <h3>Payment history</h3>
          {o.payments.length ? (
            o.payments.map((p, i) => (
              <p key={i}>
                {String(p.status)} · {money(Number(p.amount))}
              </p>
            ))
          ) : (
            <p>Awaiting payment confirmation.</p>
          )}
        </div>
      </div>
    </div>
  );
}
