import Link from "next/link";

export default function Forbidden() {
  return (
    <div className="shell" style={{ maxWidth: 640 }}>
      <main className="card ok-box">
        <h1>No access</h1>
        <p className="mut">Your role does not include this page. Ask the clinic owner if you need access.</p>
        <Link className="btn" href="/admin">
          Back to dashboard
        </Link>
      </main>
    </div>
  );
}
