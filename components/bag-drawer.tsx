"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/types";
import { post, useCart } from "./store";
type Contents = {
  lines: {
    variant_id: string;
    quantity: number;
    name: string;
    pack: string;
    price: number;
  }[];
  subtotal: number;
};
export function BagDrawer({ close }: { close: () => void }) {
  const items = useCart((s) => s.items),
    set = useCart((s) => s.set);
  const [contents, setContents] = useState<Contents | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    if (items.length) {
      post<Contents>("quote", { items })
        .then((q) => {
          if (live) {
            setContents(q);
            setError("");
          }
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }
    return () => {
      live = false;
    };
  }, [items]);
  return (
    <>
      <h2>Your bag</h2>
      {items.length ? (
        <>
          {error ? (
            <p role="alert" className="notice">
              {error}
            </p>
          ) : contents ? (
            <>
              <div>
                {contents.lines.map((l) => (
                  <div className="bag-line" key={l.variant_id}>
                    <div>
                      <b>{l.name}</b>
                      <p>
                        {l.pack} × {l.quantity} · {money(l.price * l.quantity)}
                      </p>
                    </div>
                    <button
                      className="text-link"
                      onClick={() => set(l.variant_id, 0)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div className="total-row">
                <b>Subtotal</b>
                <strong>{money(contents.subtotal)}</strong>
              </div>
            </>
          ) : (
            <p role="status">Loading your bag…</p>
          )}
          <Link className="button primary" onClick={close} href="/cart">
            View shopping bag →
          </Link>
        </>
      ) : (
        <>
          <p>Your bag is empty.</p>
          <Link className="text-link" href="/shop" onClick={close}>
            Shop microgreens →
          </Link>
        </>
      )}
    </>
  );
}
