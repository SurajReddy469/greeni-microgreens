"use client";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight } from "lucide-react";
import { useCart, post } from "./store";
import {
  money,
  type Product,
  type User,
  type Address,
  type Plan,
} from "@/lib/types";
type Quote = {
  subtotal: number;
  discount: number;
  tax: number;
  delivery: number;
  total: number;
  window?: string;
};
type Pay = {
  mode: "local" | "subscription" | "razorpay" | "covered";
  amount: number;
  id: string;
  key: string;
  reference: string;
};
type AddressRow = { id: string; label: string; address: Address };
type Handler = { razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window {
    Razorpay?: new (o: Record<string, unknown>) => {
      open: () => void;
      on: (s: string, fn: () => void) => void;
    };
  }
}
async function loadGateway() {
  if (window.Razorpay) return;
  await new Promise<void>((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => ok();
    s.onerror = () =>
      fail(Error("Payment window could not load. Please retry."));
    document.head.append(s);
  });
}
function Summary({ q, hasPin }: { q: Quote; hasPin: boolean }) {
  return (
    <>
      <div className="total-row">
        <span>Subtotal</span>
        {money(q.subtotal)}
      </div>
      <div className="total-row">
        <span>Discount</span>−{money(q.discount)}
      </div>
      <div className="total-row">
        <span>Delivery</span>
        {hasPin ? money(q.delivery) : "Check PIN at checkout"}
      </div>
      <div className="total-row">
        <span>Tax</span>
        {money(q.tax)}
      </div>
      <hr />
      <div className="total-row">
        <strong>{hasPin ? "Payable total" : "Estimated total"}</strong>
        <strong>{money(q.total)}</strong>
      </div>
      {q.window && <small>{q.window}</small>}
    </>
  );
}
export function Shopping({
  catalog,
  checkout,
  user,
  plan,
  addresses = [],
  demo,
  localPayment,
  renewId,
  renewDate,
  recurring = false,
}: {
  catalog: Product[];
  checkout: boolean;
  user: User | null;
  plan?: Plan;
  addresses?: AddressRow[];
  demo: boolean;
  localPayment: boolean;
  renewId?: string;
  renewDate?: string;
  recurring?: boolean;
}) {
  const [today] = useState(() =>
    new Date(Date.now() + 19800000).toISOString().slice(0, 10),
  );
  const router = useRouter(),
    items = useCart((c) => c.items),
    set = useCart((c) => c.set),
    coupon = useCart((c) => c.coupon),
    setCoupon = useCart((c) => c.setCoupon);
  const [code, editCode] = useState(coupon),
    [pin, editPin] = useState(""),
    [mail, setMail] = useState(user?.email || ""),
    [selected, select] = useState<Address | undefined>(),
    [q, quote] = useState<Quote | null>(null),
    [problem, feedback] = useState(""),
    [err, setErr] = useState(""),
    [busy, working] = useState(false),
    [pay, setPay] = useState<Pay | null>(null);
  const request = useRef(""),
    fingerprint = useRef(""),
    form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let live = true;
    const validatedPin = /^[1-9]\d{5}$/.test(pin) ? pin : "";
    if (!items.length && !plan) return;
    const timer = setTimeout(() => {
      post<Quote>("quote", {
        items: plan ? [] : items,
        plan_id: plan?.id,
        pin: validatedPin,
        email: mail,
        coupon: plan ? "" : coupon,
      })
        .then((v) => {
          if (live) {
            quote(v);
            feedback("");
          }
        })
        .catch((e) => {
          if (live) {
            quote(null);
            feedback(e.message);
          }
        });
    }, 140);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [items, plan, coupon, pin, mail]);
  function finish(id: string) {
    if (!plan) useCart.getState().clear();
    router.push(
      "/order-success?id=" +
        id +
        "&mode=" +
        (localPayment ? "local" : "gateway"),
    );
    router.refresh();
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setErr("");
    working(true);
    const a = Object.fromEntries(
      ["name", "phone", "line", "city", "pin", "instructions"].map((k) => [
        k,
        String(fd.get(k) || ""),
      ]),
    );
    const input = {
      items: plan ? [] : items,
      email: mail,
      address: a,
      terms: fd.get("terms") === "on",
      coupon: plan ? "" : coupon,
      plan_id: plan?.id,
      starts: plan ? String(fd.get("starts")) : undefined,
      frequency: plan ? Number(fd.get("frequency")) : undefined,
      renew_id: renewId,
      recurring: fd.get("billing") === "recurring",
    };
    const state = JSON.stringify(input);
    if (fingerprint.current !== state) {
      request.current = crypto.randomUUID();
      fingerprint.current = state;
    }
    try {
      const p = await post<Pay>("checkout", {
        ...input,
        request_id: request.current,
      });
      setPay(p);
      if (p.mode === "covered") {
        finish(p.id);
        return;
      }
      if (p.mode === "local") {
        working(false);
        return;
      }
      await loadGateway();
      if (!window.Razorpay) throw Error("Payment window unavailable.");
      const handler = async (r: Handler) => {
        try {
          await post("verify-payment", {
            id: p.id,
            payment: r.razorpay_payment_id,
            signature: r.razorpay_signature,
          });
          finish(p.id);
        } catch (e) {
          setErr((e as Error).message);
          working(false);
        }
      };
      const w = new window.Razorpay({
        key: p.key,
        [p.mode === "subscription" ? "subscription_id" : "order_id"]:
          p.reference,
        name: "Greeni Microgreens",
        description: plan?.name || "Farm shop order",
        currency: "INR",
        ...(p.mode === "subscription" ? {} : { amount: p.amount }),
        prefill: { name: a.name, email: mail, contact: a.phone },
        handler,
        modal: {
          ondismiss: () => {
            working(false);
            setErr("Payment window closed. You can retry this checkout.");
          },
        },
      });
      w.on("payment.failed", () => {
        working(false);
        setErr("Payment failed. Retry with an available payment method.");
      });
      w.open();
    } catch (e) {
      working(false);
      setErr((e as Error).message);
    }
  }
  if (!items.length && !plan)
    return (
      <div className="empty">
        <ShoppingBag style={{ margin: "auto auto 10px" }} />
        <h2>Your bag is empty</h2>
        <p>Explore this harvest and add a pack to get started.</p>
        <Link className="button primary" href="/shop">
          Shop microgreens <ArrowRight size={15} />
        </Link>
      </div>
    );
  const couponForm = !plan && (
    <div className="pin">
      <label>
        Coupon code
        <input
          value={code}
          onChange={(e) => editCode(e.target.value)}
          placeholder="Enter code"
        />
      </label>
      <button
        className="button outline"
        type="button"
        onClick={() => setCoupon(code.trim().toUpperCase())}
      >
        Apply
      </button>
      {coupon && (
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setCoupon("");
            editCode("");
          }}
        >
          Remove {coupon}
        </button>
      )}
    </div>
  );
  return (
    <div className="checkout-grid">
      <div>
        {!checkout ? (
          <div className="panel">
            <h2>Your products</h2>
            {items.map((i) => {
              const p = catalog.find((p) => p.variant_id === i.variant_id);
              return (
                <div className="bag-line" key={i.variant_id}>
                  {p && <Image src={p.image} alt="" width={75} height={64} />}
                  <div>
                    <b>{p?.name || "Unavailable product"}</b>
                    <p>
                      {p?.pack} {p && "· " + money(p.price)}
                    </p>
                  </div>
                  <div className="stepper">
                    <button
                      aria-label="Decrease"
                      onClick={() => set(i.variant_id, i.quantity - 1)}
                    >
                      <Minus size={14} />
                    </button>
                    <span>{i.quantity}</span>
                    <button
                      aria-label="Increase"
                      disabled={!p || i.quantity >= p.available}
                      onClick={() => set(i.variant_id, i.quantity + 1)}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <button
                    aria-label={"Remove " + (p?.name || "product")}
                    onClick={() => set(i.variant_id, 0)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
            {couponForm}
          </div>
        ) : (
          <form className="panel field-grid" ref={form} onSubmit={submit}>
            <h2 className="full">
              {plan ? "Plan details" : "Contact & delivery"}
            </h2>
            {demo && (
              <p className="notice full">
                {localPayment
                  ? "Development checkout. A local payment simulation records a test order. No money changes hands."
                  : "Staging checkout. Razorpay test mode is active."}{" "}
                Demo delivery PIN 500089.
              </p>
            )}
            {plan && (
              <>
                <p className="full">
                  {plan.name} · {money(plan.price)} per cycle · {plan.packs}{" "}
                  pack(s) per delivery
                </p>
                <label>
                  Delivery frequency
                  <select name="frequency">
                    {plan.frequency_days.map((n) => (
                      <option key={n} value={n}>
                        Every {n} days
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Start date
                  <input
                    name="starts"
                    type="date"
                    required
                    min={renewDate || today}
                    defaultValue={renewDate}
                  />
                </label>
                <label className="full">
                  Billing
                  <select name="billing">
                    <option value="manual">Manual renewal</option>
                    {recurring && !renewId && (
                      <option value="recurring">
                        Recurring · 12 billing cycles
                      </option>
                    )}
                  </select>
                </label>
              </>
            )}
            <label className="full">
              Email address
              <input
                type="email"
                required
                readOnly={!!user}
                value={mail}
                onChange={(e) => setMail(e.target.value)}
                autoComplete="email"
              />
            </label>
            {addresses.length > 0 && (
              <label className="full">
                Saved address
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const a = addresses.find(
                      (x) => x.id === e.target.value,
                    )?.address;
                    select(a);
                    editPin(a?.pin || "");
                  }}
                >
                  <option value="">Enter a new address</option>
                  {addresses.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label} · {x.address.pin}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="field-grid full" key={JSON.stringify(selected)}>
              <label>
                Full name
                <input
                  name="name"
                  required
                  defaultValue={selected?.name || user?.name}
                  autoComplete="name"
                />
              </label>
              <label>
                Mobile number
                <input
                  name="phone"
                  type="tel"
                  required
                  defaultValue={selected?.phone}
                  autoComplete="tel"
                />
              </label>
              <label className="full">
                Street address
                <textarea
                  name="line"
                  required
                  minLength={5}
                  defaultValue={selected?.line}
                  autoComplete="street-address"
                />
              </label>
              <label>
                City
                <input
                  name="city"
                  required
                  defaultValue={selected?.city || "Hyderabad"}
                />
              </label>
              <label>
                Delivery PIN
                <input
                  name="pin"
                  required
                  value={pin}
                  onChange={(e) => editPin(e.target.value)}
                  pattern="[1-9][0-9]{5}"
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="postal-code"
                />
              </label>
              <label className="full">
                Delivery instructions (optional)
                <textarea
                  name="instructions"
                  maxLength={500}
                  defaultValue={selected?.instructions}
                />
              </label>
            </div>
            <label className="full">
              Delivery option
              <select aria-label="Delivery option">
                <option>
                  Farm doorstep delivery{q?.window ? " · " + q.window : ""}
                </option>
              </select>
            </label>
            <label className="check full">
              <input name="terms" type="checkbox" required />
              <span>
                I accept the{" "}
                <Link className="text-link" href="/terms-and-conditions">
                  terms and conditions
                </Link>
                .
              </span>
            </label>
            <button
              className="button primary full"
              disabled={busy || !q || pin.length !== 6 || pay?.mode === "local"}
            >
              {busy
                ? "Processing…"
                : localPayment
                  ? "Reserve test order"
                  : "Continue to Razorpay"}
              <ArrowRight size={15} />
            </button>
          </form>
        )}
        {pay?.mode === "local" && (
          <div className="panel">
            <h3>Local payment simulation</h3>
            <p>
              Reservation {pay.id}. Confirm to record a simulated payment and
              schedule fulfilment.
            </p>
            <button
              className="button primary"
              disabled={busy}
              onClick={async () => {
                working(true);
                try {
                  await post("simulate", {
                    id: pay.id,
                    request_id: request.current,
                  });
                  finish(pay.id);
                } catch (e) {
                  working(false);
                  setErr((e as Error).message);
                }
              }}
            >
              Confirm simulated payment
            </button>
          </div>
        )}
        {err && (
          <p role="alert" className="feedback error">
            {err}
          </p>
        )}
      </div>
      <aside className="panel">
        <h3>Order summary</h3>
        {plan ? (
          <p>{plan.name}</p>
        ) : (
          items.map((i) => {
            const p = catalog.find((x) => x.variant_id === i.variant_id);
            return (
              <div className="total-row" key={i.variant_id}>
                <span>
                  {p?.name || "Unavailable item"} × {i.quantity}
                </span>
                <small>{p && money(p.price * i.quantity)}</small>
              </div>
            );
          })
        )}
        {checkout && couponForm}
        {q && <Summary q={q} hasPin={!!q.window} />}
        <p className={problem ? "feedback error" : ""} role="status">
          {problem}
        </p>
        {!checkout && (
          <Link className="button primary" href="/checkout">
            Proceed to checkout <ArrowRight size={16} />
          </Link>
        )}
        {demo && <small>Illustrative catalogue and charges</small>}
      </aside>
    </div>
  );
}
