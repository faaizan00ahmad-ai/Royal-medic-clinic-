import type { ReviewsView } from "@/server/domain/content";

/**
 * Google reviews from the server-side Places cache: rating, count, up to 3 reviews,
 * attribution and a link. Without a Places key it shows only a link (no fake reviews).
 */
export function Reviews({ reviews }: { reviews: ReviewsView }) {
  if (!reviews.configured) return null; // never show an empty reviews box
  if (reviews.mode === "link")
    return (
      <div
        className="card"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ fontSize: "1.05rem" }}>Patient reviews</h2>
          <p className="small mut" style={{ margin: "4px 0 0" }}>
            Read what patients say about us on Google.
          </p>
        </div>
        <a className="btn ghost sm" href={reviews.profileUrl} target="_blank" rel="noopener noreferrer">
          Read our reviews on Google
        </a>
      </div>
    );
  const stars = "★★★★★".slice(0, Math.round(reviews.rating ?? 0)).padEnd(5, "☆");
  return (
    <section className="card" aria-labelledby="rv-t">
      <div className="cardhead">
        <h2 id="rv-t" style={{ fontSize: "1.05rem" }}>
          Reviews from Google
        </h2>
        <span className="sel">
          <span className="stars" aria-hidden="true">
            {stars}
          </span>{" "}
          {reviews.rating?.toFixed(1)} · {reviews.count} reviews
        </span>
      </div>
      {(reviews.reviews ?? []).slice(0, 3).map((r, i) => (
        <div className="review" key={i}>
          <b>{r.author}</b> <span className="small mut">· {r.relativeTime}</span>
          <p className="small" style={{ margin: "4px 0 0" }}>
            {r.text.length > 280 ? `${r.text.slice(0, 277)}…` : r.text}
          </p>
        </div>
      ))}
      <p className="small mut" style={{ margin: "10px 0 0" }}>
        Showing reviews as returned by Google.{" "}
        <a href={reviews.mapsUri ?? reviews.profileUrl} target="_blank" rel="noopener noreferrer">
          Read all reviews on Google Maps
        </a>
      </p>
    </section>
  );
}
