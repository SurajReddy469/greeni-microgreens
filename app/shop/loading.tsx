export default function Loading() {
  return (
    <div className="wrap section" aria-busy="true" aria-label="Loading">
      <div className="four">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton" />
        ))}
      </div>
    </div>
  );
}
