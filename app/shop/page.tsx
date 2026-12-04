import Link from "next/link";
import { products, categories } from "@/lib/catalog";
import { Crumbs, ProductCard, Title } from "@/components/common";
export const metadata = {
  title: "Shop the farm",
  description:
    "Browse fresh microgreens, seeds, growing kits and farming accessories in Hyderabad.",
  alternates: { canonical: "/shop" },
};
export default async function Shop({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [all, cs, params] = await Promise.all([
    products(),
    categories(),
    searchParams,
  ]);
  const q = new URLSearchParams(
      Object.entries(params).flatMap(([k, v]) =>
        typeof v === "string" ? [[k, v]] : [],
      ),
    ),
    category = q.get("category") || "",
    query = q.get("q") || "",
    sort = q.get("sort") || "featured";
  const filtered = all
    .filter(
      (p) =>
        (!category || p.category_slug === category) &&
        (!query ||
          (p.name + " " + p.summary)
            .toLowerCase()
            .includes(query.toLowerCase())) &&
        (!q.get("min") || p.price >= Number(q.get("min")) * 100) &&
        (!q.get("max") || p.price <= Number(q.get("max")) * 100) &&
        (!q.get("stock") || p.available > 0),
    )
    .sort((a, b) =>
      sort === "price-asc"
        ? a.price - b.price
        : sort === "price-desc"
          ? b.price - a.price
          : sort === "newest"
            ? new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
            : Number(b.featured) - Number(a.featured),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 8)),
    page = Math.max(
      1,
      Math.min(pages, Number.parseInt(q.get("page") || "1") || 1),
    );
  function url(k: string, v: string) {
    const n = new URLSearchParams(q);
    if (k !== "page") n.delete("page");
    if (v) n.set(k, v);
    else n.delete(k);
    return "/shop?" + n;
  }
  return (
    <div className="wrap page">
      <Crumbs parts={[["Shop", "/shop"]]} />
      <Title
        eyebrow="THE FARM SHOP"
        title="Shop the farm"
        lead="Explore fresh harvests, seeds and supplies for your own growing space."
      />
      <nav className="chips" aria-label="Product categories">
        {[{ name: "All products", slug: "" }, ...cs].map((c) => (
          <Link
            className={"chip " + (category === c.slug ? "active" : "")}
            key={c.slug}
            href={url("category", c.slug)}
          >
            {c.name}
          </Link>
        ))}
      </nav>
      <form className="filters" action="/shop">
        <input type="hidden" name="category" value={category} />
        <label>
          Search
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Find a product"
          />
        </label>
        <label>
          Min ₹
          <input
            type="number"
            name="min"
            min="0"
            defaultValue={q.get("min") || ""}
          />
        </label>
        <label>
          Max ₹
          <input
            type="number"
            name="max"
            min="0"
            defaultValue={q.get("max") || ""}
          />
        </label>
        <label>
          Sort by
          <select name="sort" defaultValue={sort}>
            <option value="featured">Featured</option>
            <option value="newest">Newest</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            name="stock"
            value="1"
            defaultChecked={!!q.get("stock")}
          />
          In stock
        </label>
        <button className="button primary">Apply</button>
        <Link className="text-link" href="/shop">
          Clear filters
        </Link>
      </form>
      <p>{filtered.length} products</p>
      {filtered.length ? (
        <div className="four" style={{ marginTop: 14 }}>
          {filtered.slice((page - 1) * 8, page * 8).map((p) => (
            <ProductCard p={p} key={p.id} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <h3>No matching products</h3>
          <p>Try a different search or clear your filters.</p>
        </div>
      )}
      <nav className="pager" aria-label="Product pages">
        {Array.from({ length: pages }, (_, i) => (
          <Link
            href={url("page", String(i + 1))}
            aria-current={page === i + 1 ? "page" : undefined}
            className={page === i + 1 ? "active" : ""}
            key={i}
          >
            {i + 1}
          </Link>
        ))}
      </nav>
    </div>
  );
}
