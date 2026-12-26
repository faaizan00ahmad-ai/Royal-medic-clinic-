"use client";

/** Last-resort page when the root layout itself fails. Plain HTML: no styles or data can be relied on. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IE">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          color: "#17335b",
          maxWidth: 560,
          margin: "12vh auto",
          padding: "0 20px",
          lineHeight: 1.5,
        }}
      >
        <h1 style={{ fontSize: 28 }}>Sorry, the website did not load.</h1>
        <p>Please try again in a moment, or call the clinic on 051 876531.</p>
        <p>
          <button
            type="button"
            onClick={reset}
            style={{
              background: "#17335b",
              color: "#fff",
              border: 0,
              borderRadius: 999,
              padding: "12px 22px",
              fontSize: 16,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </p>
        <p style={{ fontSize: 14 }}>This website is not for emergencies. In an emergency call 112 or 999.</p>
      </body>
    </html>
  );
}
