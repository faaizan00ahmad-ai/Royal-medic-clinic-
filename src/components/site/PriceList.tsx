"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { artFor } from "@/lib/art";

export interface PriceRow {
  slug: string;
  name: string;
  detail: string;
  price: string;
  bookable: boolean;
  group: string;
}

/** Searchable price list (prototype prices page). Data is server-rendered from admin prices. */
export function PriceList({ rows, groups }: { rows: PriceRow[]; groups: string[] }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? rows.filter((r) => `${r.name} ${r.detail} ${r.price}`.toLowerCase().includes(n)) : rows;
  }, [rows, q]);
  return (
    <>
      <label className="search" style={{ maxWidth: 520, marginBottom: 16 }}>
        <span className="sr-only">Search prices</span>
        <Icon name="search" />
        <input type="search" placeholder="Search prices" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="grid g2" style={{ alignItems: "start" }}>
        {groups.map((g) => {
          const list = filtered.filter((r) => r.group === g);
          if (!list.length) return null;
          return (
            <section className="card plist" key={g}>
              <h2 style={{ fontSize: "1.05rem", marginBottom: 6 }}>{g}</h2>
              {list.map((r) => (
                <div className="prow" id={r.slug} key={r.slug}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- tiny decorative thumbnail */}
                  <img className="pthumb" src={artFor(r.slug)} alt="" loading="lazy" width={60} height={46} />
                  <div>
                    <b>
                      <Link href={`/services/${r.slug}`} style={{ color: "inherit", textDecoration: "none" }}>
                        {r.name}
                      </Link>
                    </b>
                    <small>{r.detail}</small>
                  </div>
                  <span className="pr">{r.price}</span>
                  {r.bookable ? (
                    <Link className="btn sm" href={`/book?service=${r.slug}`} aria-label={`Book ${r.name}`}>
                      Book
                    </Link>
                  ) : null}
                </div>
              ))}
            </section>
          );
        })}
      </div>
      {!filtered.length ? (
        <div className="card empty">
          <b>Nothing matches “{q}”</b>
        </div>
      ) : null}
    </>
  );
}
