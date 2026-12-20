/**
 * Shown instantly while the next page loads (e.g. after a menu tap when the server is waking up),
 * so a tap never looks like it did nothing.
 */
export default function Loading() {
  return (
    <section className="sec page-loading" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="pl-bar" aria-hidden="true" />
      <div className="pl-line w40" aria-hidden="true" />
      <div className="pl-line w70 tall" aria-hidden="true" />
      <div className="pl-line w55" aria-hidden="true" />
      <div className="pl-grid" aria-hidden="true">
        <div />
        <div />
        <div />
      </div>
    </section>
  );
}
