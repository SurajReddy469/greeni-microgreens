import { rows } from "@/lib/db";
import { demo } from "@/lib/env";
export async function Testimonials() {
  const reviews = await rows<{ rating: number; body: string; name: string }>(
    "select r.rating,r.body,p.name from reviews r join products p on p.id=r.product_id where r.approved and p.active and ($1 or not p.demo) order by r.updated_at desc limit 3",
    [demo],
  );
  if (!reviews.length && !demo) return null;
  return (
    <section className="wrap section">
      <h2>Customer notes</h2>
      {reviews.length ? (
        <div className="three subsection">
          {reviews.map((r, i) => (
            <blockquote key={i} className="panel">
              <p>{r.body}</p>
              <small>
                {r.name} · {r.rating}/5
              </small>
            </blockquote>
          ))}
        </div>
      ) : (
        <p>
          Development placeholder. Verified customer feedback will appear here
          after moderation.
        </p>
      )}
    </section>
  );
}
