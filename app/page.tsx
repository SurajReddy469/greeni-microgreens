import { Testimonials } from "@/components/testimonials";
import { faqContent } from "@/lib/public-data";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Leaf,
  MapPin,
  PackageOpen,
  Scissors,
  ShoppingBasket,
  Sprout,
  Sun,
  Truck,
  Wheat,
} from "lucide-react";
import { products, categories, plans, articles } from "@/lib/catalog";
import {
  ArticleCards,
  FAQs,
  PlanCards,
  ProductCard,
  SectionHead,
} from "@/components/common";
import { Newsletter } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { env } from "@/lib/env";
import { JsonLd } from "@/components/seo";
export const metadata = { alternates: { canonical: "/" } };
const values = [
  [Scissors, "Freshly Harvested", "Cut at the tender leaf stage"],
  [MapPin, "Locally Grown", "From our Hyderabad farm"],
  [Leaf, "Nutrient-Rich Greens", "A fresh addition to your plate"],
  [Truck, "Doorstep Delivery", "Check your serviceable PIN"],
] as const;
export default async function Home() {
  const [ps, cs, pl, as] = await Promise.all([
    products(),
    categories(),
    plans(),
    articles(),
  ]);
  return (
    <>
      <link
        rel="preload"
        as="image"
        type="image/avif"
        fetchPriority="high"
        imageSrcSet="/images/hero-480.avif 480w, /images/hero-680.avif 680w, /images/hero-768.avif 768w, /images/hero-1200.avif 1200w"
        imageSizes="(max-width:640px) calc(100vw - 42px), (max-width:800px) calc(50vw - 35px), 48vw"
      />
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Greeni Microgreens",
          url: env.NEXT_PUBLIC_SITE_URL,
          logo: env.NEXT_PUBLIC_SITE_URL + "/logos/horizontal.svg",
          telephone: "+918328288523",
        }}
      />
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <div className="kicker hero-kicker">
              <span />
              FRESH <i>•</i> LOCAL <i>•</i> NUTRITIOUS
            </div>
            <h1>
              Small Greens.
              <br />
              <em>Big Nutrition.</em>
            </h1>
            <p>
              Discover freshly grown, nutrient-rich microgreens delivered
              straight from our urban farm to your doorstep.
            </p>
            <div className="hero-buttons">
              <Button asChild>
                <Link href="/shop">
                  Shop Microgreens <ArrowRight size={17} />
                </Link>
              </Button>
              <Link href="/subscriptions" className="text-link">
                Explore Subscription Plans <ArrowUpRight size={15} />
              </Link>
            </div>
          </div>
          <figure className="hero-figure">
            <div className="hero-img">
              <picture>
                <source
                  type="image/avif"
                  srcSet="/images/hero-480.avif 480w, /images/hero-680.avif 680w, /images/hero-768.avif 768w, /images/hero-1200.avif 1200w"
                  sizes="(max-width:640px) calc(100vw - 42px), (max-width:800px) calc(50vw - 35px), 48vw"
                />
                <Image
                  src="/images/hero.webp"
                  alt="Sunlight on a tray of young radish and broccoli microgreens"
                  fetchPriority="high"
                  loading="eager"
                  unoptimized
                  fill
                  sizes="(max-width:640px) calc(100vw - 42px), (max-width:800px) calc(50vw - 35px), 48vw"
                />
              </picture>
            </div>
            <figcaption>
              <span className="caption-icon">
                <Sprout size={23} />
              </span>
              <span>
                <b>From our urban farm</b>
                <small>
                  <MapPin size={10} /> Hyderabad, Telangana
                </small>
              </span>
            </figcaption>
          </figure>
        </div>
      </section>
      <div className="value-strip">
        <div className="wrap value-grid">
          {values.map(([Icon, title, sub]) => (
            <div key={title}>
              <span>
                <Icon size={24} strokeWidth={1.45} />
              </span>
              <div>
                <b>{title}</b>
                <small>{sub}</small>
              </div>
            </div>
          ))}
        </div>
      </div>
      <section className="wrap section">
        <SectionHead
          kicker="THE FARM SHOP"
          title="Shop by category"
          href="/shop"
          cta="Explore the shop"
        />
        <div className="four categories">
          {cs.map((c, i) => (
            <Link key={c.id} href={"/shop?category=" + c.slug}>
              <div className="category-img">
                <Image
                  src={c.image}
                  alt={c.name}
                  fill
                  sizes="(max-width:640px) 48vw,24vw"
                />
              </div>
              <div className="cat-name">
                <div>
                  <small>
                    {
                      [
                        "FRESH FROM THE FARM",
                        "SOW YOUR OWN",
                        "GROW AT HOME",
                        "GROWING ESSENTIALS",
                      ][i]
                    }
                  </small>
                  <h3>{c.name}</h3>
                </div>
                <ArrowUpRight size={19} />
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section className="soft">
        <div className="wrap section">
          <SectionHead
            kicker="FROM THE GROWING TRAYS"
            title="Featured greens"
            href="/shop"
            cta="View all products"
          />
          <div className="four">
            {ps
              .filter((p) => p.featured)
              .slice(0, 4)
              .map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
          </div>
        </div>
      </section>
      <section className="wrap section editorial">
        <div className="editorial-img">
          <Image
            src="/images/salad.webp"
            fill
            sizes="(max-width:760px) 95vw,48vw"
            alt="A salad finished with delicate young microgreen leaves"
          />
        </div>
        <div>
          <div className="kicker">THE FIRST LEAVES</div>
          <h2>What are microgreens?</h2>
          <p>
            Small in size and full of flavour, microgreens are young edible
            plants harvested at the first-leaf stage. Try peppery radish on
            toast, sweet pea shoots in a salad or tender broccoli greens over a
            warm bowl.
          </p>
          <Link className="text-link" href="/about">
            Why choose Greeni? <ArrowRight size={16} />
          </Link>
        </div>
      </section>
      <section className="wrap why">
        <h2>Why choose Greeni?</h2>
        <p>
          Local growing and planned harvests bring fresh varieties to Hyderabad
          kitchens. Choose a single delivery or a flexible subscription.
          Reusable growing trays support our goal of reducing farm waste.
        </p>
      </section>
      <section className="soft">
        <div className="wrap section">
          <SectionHead
            kicker="GREENS ON REPEAT"
            title="Subscription plans"
            href="/subscriptions"
            cta="Compare plans"
          />
          <PlanCards plans={pl} />
        </div>
      </section>
      <section className="wrap section">
        <SectionHead title="From our farm to your plate" />
        <div className="four steps">
          {[
            [ShoppingBasket, "Choose your greens"],
            [Sun, "We grow and harvest"],
            [PackageOpen, "We carefully pack"],
            [Truck, "Receive at your doorstep"],
          ].map(([I, t], i) => {
            const Icon = I as typeof Wheat;
            return (
              <div key={String(t)}>
                <Icon />
                <small>STEP 0{i + 1}</small>
                <h3>{String(t)}</h3>
              </div>
            );
          })}
        </div>
      </section>
      <section className="grow-banner wrap">
        <Image
          src="/images/kit.webp"
          width={360}
          height={260}
          alt="Tray and seeds for growing greens at home"
        />
        <div>
          <div className="kicker">GROW WITH GREENI</div>
          <h2>Your own kitchen garden.</h2>
          <p>
            Start with a tray, a little growing medium and seeds. Our kits bring
            the basics together for a first harvest.
          </p>
          <Link
            className="button primary"
            href="/shop?category=diy-growing-kits"
          >
            Shop growing kits <ArrowRight size={16} />
          </Link>
        </div>
      </section>
      <section className="wrap section pair">
        <article>
          <Sprout />
          <h3>Greens for your business</h3>
          <p>
            For restaurants, hotels, cafés, nutritionists, grocery stores and
            corporate kitchens.
          </p>
          <Link href="/bulk-orders" className="text-link">
            Request a bulk order quote <ArrowRight size={15} />
          </Link>
        </article>
        <article>
          <CalendarDays />
          <h3>Farm workshops</h3>
          <p>
            Explore sowing, tray care and harvesting. Register your interest for
            the next session.
          </p>
          <Link href="/workshops" className="text-link">
            Learn more <ArrowRight size={15} />
          </Link>
        </article>
      </section>
      <section className="soft">
        <div className="wrap section">
          <SectionHead
            kicker="THE GREENI JOURNAL"
            title="Field notes & recipes"
            href="/blog"
            cta="All articles"
          />
          <ArticleCards articles={as.slice(0, 3)} />
        </div>
      </section>
      <section className="wrap section">
        <SectionHead title="Frequently asked questions" />
        <FAQs items={await faqContent()} />
      </section>
      <Testimonials />
      <Newsletter />
    </>
  );
}
