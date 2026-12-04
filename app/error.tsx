"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="wrap section empty">
      <h2>We couldn’t load this page.</h2>
      <p>Please try again, or contact Greeni for help.</p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
