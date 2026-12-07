export default function Loading() {
  return (
    <div role="status" aria-label="Loading page" className="container-page min-h-screen animate-pulse py-16">
      <div className="h-4 w-32 rounded bg-line" />
      <div className="mt-4 h-10 w-2/3 rounded bg-line" />
      <div className="mt-4 h-4 w-1/2 rounded bg-line" />
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-56 rounded-2xl bg-line" />
        ))}
      </div>
    </div>
  );
}
