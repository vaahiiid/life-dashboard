// Shown instantly while a page's data loads, instead of a frozen screen.
export default function Loading() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-6 h-8 w-48" />
      <div className="skeleton mb-4 h-32 w-full rounded-2xl" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="skeleton h-40 rounded-2xl" />
        <div className="skeleton h-40 rounded-2xl" />
      </div>
      <div className="skeleton mt-4 h-24 w-full rounded-2xl" />
    </div>
  );
}
