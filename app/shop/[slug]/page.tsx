import { notFound } from "next/navigation";
import { products } from "@/lib/catalog";
import { rows } from "@/lib/db";
import { Crumbs, ProductCard, SectionHead, Title } from "@/components/common";
import { BuyBox, Gallery } from "@/components/product-actions";
import { JsonLd } from "@/components/seo";
import { env } from "@/lib/env";
import { currentUser } from "@/lib/auth";
import { ActionForm } from "@/components/forms";
type Props = { params: Promise<{ slug: string }> };
async function get(slug: string) {
  const ps = await products();
  const p = ps.find((v) => v.slug === slug);
  if (!p) notFound();
  return { ps, p };
}
export async function generateMetadata({ params }: Props) {
  const { p } = await get((await params).slug);
  return {
    title: p.seo_title || p.name,
    description: p.seo_description || p.summary,
    alternates: { canonical: "/shop/" + p.slug },
    openGraph: { images: [p.image] },
  };
}
export default async function Product({ params }: Props) {
  const { p, ps } = await get((await params).slug);
  const [variants, images, reviews, u] = await Promise.all([
    rows<{ id: string; pack: string; price: number; available: number }>(
      "select v.id,v.pack,coalesce(v.sale_price,v.price) price,i.quantity-i.reserved available from product_variants v join inventory i on i.variant_id=v.id where product_id=$1 order by v.price,v.id",
      [p.id],
    ),
    rows<{ url: string; alt: string }>(
      "select url,alt from product_images where product_id=$1 order by position,id",
      [p.id],
    ),
    rows<{ rating: number; body: string }>(
      "select rating,body from reviews where product_id=$1 and approved order by created_at desc",
      [p.id],
    ),
    currentUser(),
  ]);
  return (
    <div className="wrap page">
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: p.name,
          description: p.summary,
          image: env.NEXT_PUBLIC_SITE_URL + p.image,
          ...(!p.demo
            ? {
                offers: {
                  "@type": "Offer",
                  price: p.price / 100,
                  priceCurrency: "INR",
                  availability:
                    "https://schema.org/" +
                    (p.available ? "InStock" : "OutOfStock"),
                },
              }
            : {}),
        }}
      />
      <Crumbs
        parts={[
          ["Shop", "/shop"],
          [p.name, "/shop/" + p.slug],
        ]}
      />
      <div className="detail-grid">
        <Gallery
          images={images.length ? images : [{ url: p.image, alt: p.name }]}
        />
        <div>
          <Title
            title={p.name}
            eyebrow={p.category.toUpperCase()}
            lead={p.summary}
          />
          <BuyBox variants={variants} demo={p.demo} />
        </div>
      </div>
      <div className="section two">
        <section className="prose">
          <h2>About this product</h2>
          <p>{p.description}</p>
          {[
            ["Storage", p.storage],
            ["How to use", p.usage],
            ["Nutrition", p.nutrition],
          ]
            .filter(([, v]) => v)
            .map(([t, v]) => (
              <div key={t}>
                <h3>{t}</h3>
                <p>{v}</p>
              </div>
            ))}
        </section>
        <section className="panel">
          <h3>Customer reviews</h3>
          {reviews.length ? (
            reviews.map((r, i) => (
              <p key={i}>
                {r.rating}/5 · {r.body}
              </p>
            ))
          ) : (
            <p>No published reviews yet.</p>
          )}
          {u && (
            <ActionForm
              op="review"
              extra={{ product_id: p.id }}
              fields={[
                {
                  name: "rating",
                  label: "Rating out of five",
                  options: ["5", "4", "3", "2", "1"],
                },
                { name: "body", label: "Your experience", type: "textarea" },
              ]}
              button="Submit verified-purchase review"
              success="Review submitted for moderation."
            />
          )}
        </section>
      </div>
      <SectionHead title="Explore more" href="/shop" cta="All products" />
      <div className="four">
        {ps
          .filter((x) => x.id !== p.id && x.category_slug === p.category_slug)
          .slice(0, 4)
          .map((x) => (
            <ProductCard p={x} key={x.id} />
          ))}
      </div>
    </div>
  );
}
