"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Minus, ShoppingBag, ArrowRight, Maximize2 } from "lucide-react";
import type { Product } from "@/lib/types";
import { money } from "@/lib/types";
import { useCart, post } from "./store";
type Variant = { id: string; pack: string; price: number; available: number };
export function QuickAdd({ p }: { p: Product }) {
  const qty = useCart(
      (c) => c.items.find((i) => i.variant_id === p.variant_id)?.quantity || 0,
    ),
    set = useCart((c) => c.set);
  return (
    <button
      className="mini-add"
      disabled={qty >= p.available}
      onClick={() => set(p.variant_id, qty + 1)}
      aria-label={"Add " + p.name + " to bag"}
    >
      <Plus size={15} />
      {qty ? "In bag · " + qty : "Add to cart"}
    </button>
  );
}
export function PinCheck({ demo }: { demo: boolean }) {
  const [msg, set] = useState("");
  return (
    <form
      className="pin"
      onSubmit={async (e) => {
        e.preventDefault();
        const pin = new FormData(e.currentTarget).get("pin");
        try {
          const z = await post<{ window: string; charge: number }>("pin", {
            pin,
          });
          set(z.window + " · Delivery " + money(z.charge));
        } catch (e) {
          set((e as Error).message);
        }
      }}
    >
      <label>
        Check delivery PIN
        <input
          aria-label="Delivery PIN code"
          name="pin"
          required
          inputMode="numeric"
          pattern="[1-9][0-9]{5}"
          maxLength={6}
          placeholder="Enter PIN code"
        />
      </label>
      <button className="button outline">Check</button>
      {demo && <small>Demo PIN 500089</small>}
      <span role="status">{msg}</span>
    </form>
  );
}
export function BuyBox({
  variants,
  demo,
}: {
  variants: Variant[];
  demo: boolean;
}) {
  const [id, choose] = useState(variants[0].id),
    [n, qty] = useState(1),
    [msg, setMsg] = useState("");
  const items = useCart((c) => c.items),
    set = useCart((c) => c.set),
    router = useRouter(),
    v = variants.find((x) => x.id === id)!;
  const current = items.find((i) => i.variant_id === id)?.quantity || 0;
  function add(buy: boolean) {
    if (n + current > v.available) {
      setMsg(
        "Only " +
          v.available +
          " packs available, including packs already in your bag.",
      );
      return;
    }
    set(id, n + current);
    setMsg("Added to your bag.");
    if (buy) router.push("/checkout");
  }
  return (
    <div className="buybox">
      <strong className="price">{money(v.price)}</strong>
      <p>
        {demo ? "Illustrative price and stock · " : ""}
        {v.available > 0 ? "Available" : "Sold out"}
      </p>
      <label>
        Pack size
        <select
          value={id}
          onChange={(e) => {
            choose(e.target.value);
            qty(1);
          }}
        >
          {variants.map((o) => (
            <option key={o.id} value={o.id}>
              {o.pack}
            </option>
          ))}
        </select>
      </label>
      <div className="buyrow">
        <div className="stepper">
          <button
            aria-label="Decrease quantity"
            onClick={() => qty(Math.max(1, n - 1))}
          >
            <Minus size={14} />
          </button>
          <span>{n}</span>
          <button
            aria-label="Increase quantity"
            onClick={() => qty(Math.min(v.available, n + 1))}
          >
            <Plus size={14} />
          </button>
        </div>
        <button
          disabled={v.available < 1}
          className="button primary"
          onClick={() => add(false)}
        >
          <ShoppingBag size={17} />
          Add to cart
        </button>
        <button
          disabled={v.available < 1}
          className="text-link"
          onClick={() => add(true)}
        >
          Buy now <ArrowRight size={16} />
        </button>
      </div>
      <p role="status">{msg}</p>
      <PinCheck demo={demo} />
    </div>
  );
}
export function Gallery({
  images,
}: {
  images: { url: string; alt: string }[];
}) {
  const [index, choose] = useState(0),
    [zoom, setZoom] = useState(false);
  const img = images[index];
  return (
    <div>
      <button
        className={"gallery " + (zoom ? "zoom" : "")}
        aria-label={zoom ? "Zoom out" : "Zoom in"}
        aria-pressed={zoom}
        onClick={() => setZoom(!zoom)}
      >
        <Image
          src={img.url}
          alt={img.alt}
          fill
          sizes="(max-width:760px) 95vw,46vw"
          priority
        />
        <span>
          <Maximize2 size={18} />
        </span>
      </button>
      {images.length > 1 && (
        <div className="thumbs">
          {images.map((im, i) => (
            <button
              key={im.url + i}
              onClick={() => choose(i)}
              aria-label={"View image " + (i + 1)}
            >
              <Image src={im.url} alt="" width={80} height={65} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
