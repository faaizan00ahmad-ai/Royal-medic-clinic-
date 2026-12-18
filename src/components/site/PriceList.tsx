"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";

export interface PriceRow {
  slug: string;
  name: string;
  detail: string;
  duration: string;
  price: string;
  bookable: boolean;
  group: string;
  /** Detail page (defaults to the service page). */
  href?: string;
}

/** Searchable price table, one table per group. Data is server-rendered from admin prices. */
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
      {groups.map((g) => {
        const list = filtered.filter((r) => r.group === g);
        if (!list.length) return null;
        return (
          <section className="card ptable" key={g} aria-labelledby={`pg-${g}`}>
            <h2 id={`pg-${g}`}>{g}</h2>
            <table>
              <thead>
                <tr>
                  <th scope="col">Service</th>
                  <th scope="col">Length</th>
                  <th scope="col">Price</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr id={r.slug} key={r.slug}>
                    <th scope="row">
                      <Link href={r.href ?? `/services/${r.slug}`}>{r.name}</Link>
                      <small>{r.detail}</small>
                    </th>
                    <td className="plen">{r.duration}</td>
                    <td className="pr">{r.price}</td>
                    <td className="pact">
                      {r.bookable ? (
                        <Link
                          className="btn sm"
                          href={`/book?service=${r.slug}`}
                          aria-label={`Book ${r.name}`}
                        >
                          Book
                        </Link>
                      ) : (
                        <Link
                          className="btn ghost sm"
                          href={r.href ?? `/services/${r.slug}`}
                          aria-label={`Details for ${r.name}`}
                        >
                          Details
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      {!filtered.length ? (
        <div className="card empty">
          <b>Nothing matches “{q}”</b>
        </div>
      ) : null}
    </>
  );
}
