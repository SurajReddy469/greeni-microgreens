import Link from "next/link";
export default function Unknown() {
  return (
    <div className="wrap section empty">
      <h1>Page not found</h1>
      <p>Explore the shop or return to the farm homepage.</p>
      <Link className="button primary" href="/shop">
        Browse the shop
      </Link>
    </div>
  );
}
