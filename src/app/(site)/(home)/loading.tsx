/**
 * Home-page skeleton. The home page is full width, so its skeleton is too: the page does not jump
 * sideways when the real content replaces it (layout shift).
 */
export default function Loading() {
  return (
    <section className="sec page-loading full" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="pl-bar" aria-hidden="true" />
      <div className="pl-line w40" aria-hidden="true" />
      <div className="pl-line w70 tall" aria-hidden="true" />
      <div className="pl-line w55" aria-hidden="true" />
    </section>
  );
}
