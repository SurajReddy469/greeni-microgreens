import { notFound } from "next/navigation";
import Image from "next/image";
import { articles } from "@/lib/catalog";
import { ArticleCards, Crumbs, Title } from "@/components/common";
import { JsonLd } from "@/components/seo";
import { env } from "@/lib/env";
type Props = { params: Promise<{ slug: string }> };
async function get(slug: string) {
  const all = await articles(),
    a = all.find((x) => x.slug === slug);
  if (!a) notFound();
  return { a, all };
}
export async function generateMetadata({ params }: Props) {
  const { a } = await get((await params).slug);
  return {
    title: a.seo_title || a.title,
    description: a.seo_description || a.summary,
    alternates: { canonical: "/blog/" + a.slug },
    openGraph: { images: [a.image] },
  };
}
export default async function Article({ params }: Props) {
  const { a, all } = await get((await params).slug);
  return (
    <div className="wrap page">
      <Crumbs
        parts={[
          ["Journal", "/blog"],
          [a.title, "/blog/" + a.slug],
        ]}
      />
      <article className="narrow">
        <Title eyebrow={a.category} title={a.title} lead={a.summary} />
        <small>
          {a.author} ·{" "}
          {new Date(a.published_at).toLocaleDateString("en-IN", {
            timeZone: "Asia/Kolkata",
          })}{" "}
          · {Math.max(1, Math.ceil(a.body.split(/\s+/).length / 200))} min read
        </small>
        <div className="cover">
          <Image
            fill
            src={a.image}
            alt={a.title}
            sizes="(max-width:700px) 94vw,740px"
          />
        </div>
        <div className="prose">
          {a.body.split(/\n\s*\n/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <a
          className="text-link"
          href={
            "https://wa.me/?text=" +
            encodeURIComponent(
              a.title + " " + env.NEXT_PUBLIC_SITE_URL + "/blog/" + a.slug,
            )
          }
        >
          Share this article on WhatsApp ↗
        </a>
      </article>
      <section className="subsection">
        <h2>More from the journal</h2>
        <ArticleCards articles={all.filter((x) => x.id !== a.id).slice(0, 3)} />
      </section>
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: a.title,
          description: a.summary,
          image: a.image,
          datePublished: a.published_at,
          author: { "@type": "Organization", name: a.author },
        }}
      />
    </div>
  );
}
