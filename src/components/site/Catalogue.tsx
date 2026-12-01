"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { artFor } from "@/lib/art";
import { Icon } from "@/components/ui/Icon";

export interface CatItem {
  slug: string;
  name: string;
  meta: string;
  text: string;
  price: string;
  bookable: boolean;
  rail: string;
  highlights: string[];
  imageUrl: string | null;
}
export interface CatRail {
  key: string;
  title: string;
  sub: string;
  tag: string;
}

/** Services catalogue: filter chips, search, horizontal rails and a detail sheet (prototype). */
export function Catalogue({ rails, items }: { rails: CatRail[]; items: CatItem[] }) {
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<CatItem | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rails
      .filter((r) => filter === "all" || filter === r.key)
      .map((r) => ({
        rail: r,
        items: items.filter(
          (i) =>
            i.rail === r.key && (!needle || `${i.name} ${i.text} ${i.meta}`.toLowerCase().includes(needle)),
        ),
      }))
      .filter((r) => r.items.length);
  }, [rails, items, filter, q]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add("noscroll");
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("noscroll");
      document.removeEventListener("keydown", onKey);
      opener.current?.focus();
    };
  }, [open]);

  const scroll = (el: HTMLElement, dir: number) => {
    const rail = el.closest(".railsec")?.querySelector<HTMLElement>(".rail");
    rail?.scrollBy({ left: dir * Math.max(240, rail.clientWidth * 0.8), behavior: "smooth" });
  };

  return (
    <>
      <div className="toolbar">
        <div className="chipbar" role="group" aria-label="Filter services">
          {[{ key: "all", title: "All" }, ...rails].map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={filter === c.key}
              className={`fchip${filter === c.key ? " on" : ""}`}
              onClick={() => setFilter(c.key)}
            >
              {c.title}
            </button>
          ))}
        </div>
        <label className="search">
          <span className="sr-only">Search services</span>
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search services, tests, packages"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>
      {shown.length === 0 ? (
        <div className="card empty">
          <b>No services match “{q}”</b>
          <p className="mut small">Try a different word, or phone the clinic.</p>
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => {
              setQ("");
              setFilter("all");
            }}
          >
            Clear search
          </button>
        </div>
      ) : null}
      {shown.map(({ rail, items: list }) => (
        <section className="railsec" aria-label={rail.title} key={rail.key}>
          <div className="railhead">
            <div>
              <h2>{rail.title}</h2>
              <p className="mut small" style={{ margin: "2px 0 0" }}>
                {rail.sub} · {list.length} {list.length === 1 ? "item" : "items"}
              </p>
            </div>
            <div className="railbtns">
              <button
                type="button"
                aria-label={`Scroll ${rail.title} left`}
                onClick={(e) => scroll(e.currentTarget, -1)}
              >
                ‹
              </button>
              <button
                type="button"
                aria-label={`Scroll ${rail.title} right`}
                onClick={(e) => scroll(e.currentTarget, 1)}
              >
                ›
              </button>
            </div>
          </div>
          <div className="railwrap">
            <div className="rail" tabIndex={0} role="region" aria-label={`${rail.title} carousel`}>
              {list.map((it) => (
                <article className="rcard" key={it.slug}>
                  <div className="rimg">
                    {/* eslint-disable-next-line @next/next/no-img-element -- small static art; next/image adds no value for SVG */}
                    <img
                      src={it.imageUrl || artFor(it.slug)}
                      alt=""
                      loading="lazy"
                      width={290}
                      height={150}
                    />
                    <span className="rtag">{rail.tag}</span>
                  </div>
                  <div className="rbody">
                    <h3>
                      <button
                        type="button"
                        style={{ all: "unset", cursor: "pointer" }}
                        onClick={(e) => {
                          opener.current = e.currentTarget;
                          setOpen(it);
                        }}
                      >
                        {it.name}
                      </button>
                    </h3>
                    <p className="rmeta">{it.meta}</p>
                    <p className="rtext">{it.text}</p>
                  </div>
                  <div className="rfoot">
                    <span className="price">{it.price || " "}</span>
                    {it.bookable ? (
                      <Link className="btn sm" href={`/book?service=${it.slug}`}>
                        Book
                      </Link>
                    ) : (
                      <Link className="rcta" href={`/services/${it.slug}`}>
                        Details ›
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ))}
      {open ? (
        <div
          className="sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sh-t"
          onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        >
          <div className="sheetbox">
            <div className="sheetimg">
              {/* eslint-disable-next-line @next/next/no-img-element -- decorative art */}
              <img src={open.imageUrl || artFor(open.slug)} alt="" />
            </div>
            <button
              ref={closeRef}
              type="button"
              className="sheetx"
              aria-label="Close details"
              onClick={() => setOpen(null)}
            >
              ×
            </button>
            <p className="eyebrow">{open.meta}</p>
            <h2 id="sh-t">{open.name}</h2>
            {open.price ? (
              <p className="price" style={{ fontSize: "1.6rem", margin: "6px 0" }}>
                {open.price}
              </p>
            ) : null}
            <p className="mut">{open.text}</p>
            {open.highlights.length ? (
              <ul className="ticks">
                {open.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            ) : null}
            <div className="row" style={{ marginTop: 18 }}>
              {open.bookable ? (
                <Link className="btn" href={`/book?service=${open.slug}`}>
                  Book this service
                </Link>
              ) : (
                <Link className="btn" href="/contact">
                  Enquire
                </Link>
              )}
              <Link className="btn ghost" href={`/services/${open.slug}`}>
                Full details
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
