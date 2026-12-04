"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Leaf,
  Menu,
  Search,
  ShoppingBag,
  UserRound,
  X,
  MessageCircle,
} from "lucide-react";

import { BagDrawer } from "./bag-drawer";
import { useCart, post } from "./store";
import type { CartItem } from "@/lib/types";
const nav = [
  ["Home", "/"],
  ["Shop", "/shop"],
  ["Subscription Plans", "/subscriptions"],
  ["About Us", "/about"],
  ["Workshops", "/workshops"],
  ["Blogs", "/blog"],
  ["Contact", "/contact"],
];
export function Header({ userId }: { userId?: string }) {
  const path = usePathname(),
    router = useRouter();
  const [panel, open] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const items = useCart((s) => s.items);
  const replace = useCart((s) => s.replace);
  const [syncedUser, mark] = useState<string | undefined>();
  useEffect(() => {
    let live = true;
    async function init() {
      await useCart.persist.rehydrate();
      if (!live) return;
      const prev = localStorage.getItem("greeni-cart-owner");
      if (!userId && prev) {
        useCart.getState().clear();
        localStorage.removeItem("greeni-cart-owner");
      }
      if (userId) {
        const guest = prev ? [] : useCart.getState().items;
        const mergeId = guest.length
          ? sessionStorage.getItem("greeni-merge") || crypto.randomUUID()
          : undefined;
        if (mergeId) sessionStorage.setItem("greeni-merge", mergeId);
        const r = await post<{ items: CartItem[] }>("cart-merge", {
          items: guest,
          merge_id: mergeId,
        });
        if (live) {
          replace(r.items);
          localStorage.setItem("greeni-cart-owner", userId);
          sessionStorage.removeItem("greeni-merge");
        }
      }
      if (live) mark(userId);
    }
    init().catch(() => {
      if (live) mark(undefined);
    });
    return () => {
      live = false;
    };
  }, [userId, replace]);
  useEffect(() => {
    if (!userId || syncedUser !== userId) return;
    let queue = Promise.resolve();
    return useCart.subscribe((c, prev) => {
      if (c.items !== prev.items)
        queue = queue
          .then(async () => {
            await post("cart-save", { items: c.items });
          })
          .catch(() => {});
    });
  }, [syncedUser, userId]);
  function show(s: string) {
    open(s);
    dialog.current?.showModal();
    if (
      s !== "bag" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const dialogElement = dialog.current;
      void import("motion/mini").then(({ animate }) => {
        if (dialogElement?.open)
          animate(dialogElement, { opacity: [0, 1] }, { duration: 0.16 });
      });
    }
  }
  function close() {
    dialog.current?.close();
    open("");
  }
  return (
    <>
      <div className="announcement">
        <Leaf size={13} /> Freshly Harvested. Delivered Across Hyderabad.{" "}
        <Link href="/subscriptions">
          Explore plans <ArrowRight size={12} />
        </Link>
      </div>
      <header className="header">
        <div className="header-in">
          <Link href="/" aria-label="Greeni Microgreens home">
            <Image
              src="/logos/horizontal.svg"
              alt="Greeni Microgreens"
              width={153}
              height={46}
              loading="eager"
            />
          </Link>
          <nav className="mainnav" aria-label="Main navigation">
            {nav.map(([n, h]) => (
              <Link
                key={h}
                className={
                  (h === "/" ? path === "/" : path.startsWith(h))
                    ? "active"
                    : ""
                }
                href={h}
              >
                {n}
              </Link>
            ))}
          </nav>
          <div className="tools">
            <button aria-label="Search products" onClick={() => show("search")}>
              <Search />
            </button>
            <Link href="/account" aria-label="My account">
              <UserRound />
            </Link>
            <Link
              href="/cart"
              className="bag-icon"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  show("bag");
                }
              }}
              aria-label={
                "Shopping bag, " +
                items.reduce((s, i) => s + i.quantity, 0) +
                " items"
              }
            >
              <ShoppingBag />
              <b>{items.reduce((s, i) => s + i.quantity, 0)}</b>
            </Link>
            <button
              className="menubtn"
              aria-label="Open navigation"
              onClick={() => show("menu")}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <dialog
        ref={dialog}
        onCancel={() => open("")}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
        aria-label={
          panel === "bag"
            ? "Shopping bag"
            : panel === "menu"
              ? "Navigation"
              : "Search products"
        }
        className={"nav-dialog " + (panel === "bag" ? "bag-drawer" : "")}
      >
        <div>
          <button className="dialog-close" onClick={close} aria-label="Close">
            <X />
          </button>
          {panel === "bag" ? (
            <BagDrawer close={close} />
          ) : panel === "search" ? (
            <>
              <h2>Find your greens</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = new FormData(e.currentTarget).get("q");
                  close();
                  router.push("/shop?q=" + encodeURIComponent(String(q || "")));
                }}
              >
                <label>
                  Search the shop
                  <input
                    name="q"
                    type="search"
                    autoFocus
                    placeholder="Try radish or growing kits"
                  />
                </label>
                <button className="button primary">
                  Search <Search size={17} />
                </button>
              </form>
            </>
          ) : (
            <nav aria-label="Mobile navigation">
              {nav.map(([n, h]) => (
                <Link onClick={close} href={h} key={h}>
                  {n}
                  <ChevronRight size={17} />
                </Link>
              ))}
            </nav>
          )}
        </div>
      </dialog>
    </>
  );
}
export function WhatsApp() {
  return (
    <a
      className="whatsapp"
      aria-label="Chat with Greeni on WhatsApp"
      href={
        "https://wa.me/" +
        (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "918328288523")
      }
    >
      <MessageCircle size={22} />
    </a>
  );
}
