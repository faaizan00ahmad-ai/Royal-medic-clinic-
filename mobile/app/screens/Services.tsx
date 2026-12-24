import { useMemo, useState } from "react";
import type { Catalogue, Service } from "../api";
import type { Nav } from "../main";
import { priceLabel } from "../format";
import { Icon, Sheet, TopBar, categoryIcon } from "../ui";

export function Services({ cat, nav, initialPackages }: { cat: Catalogue; nav: Nav; initialPackages: boolean }) {
  const [view, setView] = useState<"services" | "packages">(initialPackages ? "packages" : "services");
  const [q, setQ] = useState("");
  const [catSlug, setCatSlug] = useState<string>("all");
  const [group, setGroup] = useState<string>("all");
  const [open, setOpen] = useState<Service | null>(null);
  const needle = q.trim().toLowerCase();

  const services = useMemo(
    () =>
      cat.services.filter(
        (s) =>
          (catSlug === "all" || s.category === catSlug) &&
          (!needle || `${s.name} ${s.summary}`.toLowerCase().includes(needle)),
      ),
    [cat.services, catSlug, needle],
  );
  const packages = useMemo(
    () =>
      cat.packages.filter(
        (p) =>
          (group === "all" || p.group === group) &&
          (!needle || `${p.name} ${p.tagline} ${p.summary}`.toLowerCase().includes(needle)),
      ),
    [cat.packages, group, needle],
  );

  return (
    <div className="screen">
      <TopBar
        title="Services"
        sub={
          <>
            <div className="segmented" role="tablist">
              <button role="tab" aria-selected={view === "services"} onClick={() => setView("services")}>
                Book online
              </button>
              <button role="tab" aria-selected={view === "packages"} onClick={() => setView("packages")}>
                Packages
              </button>
            </div>
            <label className="search">
              <Icon name="search" size={20} />
              <input
                type="search"
                placeholder={view === "services" ? "Search services" : "Search packages"}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search"
              />
            </label>
            <div className="chips">
              {view === "services" ? (
                <>
                  <Chip on={catSlug === "all"} onClick={() => setCatSlug("all")} label="All" />
                  {cat.categories.map((c) => (
                    <Chip key={c.slug} on={catSlug === c.slug} onClick={() => setCatSlug(c.slug)} label={c.name} />
                  ))}
                </>
              ) : (
                <>
                  <Chip on={group === "all"} onClick={() => setGroup("all")} label="All" />
                  {cat.packageGroups.map((g) => (
                    <Chip key={g.key} on={group === g.key} onClick={() => setGroup(g.key)} label={g.name} />
                  ))}
                </>
              )}
            </div>
          </>
        }
      />

      {view === "services" ? (
        <ul className="list">
          {services.map((s) => (
            <li key={s.slug}>
              <button className="row" onClick={() => setOpen(s)}>
                <span className="row-icon">
                  <Icon name={categoryIcon(s.slug)} />
                </span>
                <span className="row-main">
                  <span className="row-title">{s.name}</span>
                  <span className="row-sub">{s.summary}</span>
                  <span className="row-meta">
                    <b>{priceLabel(s)}</b> · {s.durationMin} min
                  </span>
                </span>
                <Icon name="next" size={20} />
              </button>
            </li>
          ))}
          {!services.length ? <li className="empty">No services match “{q}”.</li> : null}
        </ul>
      ) : (
        <ul className="list">
          {packages.map((p) => (
            <li key={p.slug}>
              <button className="row" onClick={() => nav.pkg(p)}>
                <span className="row-icon pk">
                  <Icon name={p.group === "heart" ? "heart" : p.group === "injuries" ? "bolt" : "shield"} />
                </span>
                <span className="row-main">
                  <span className="row-title">
                    {p.name} {p.tier ? <span className={`tier ${p.tier.toLowerCase()}`}>{p.tier}</span> : null}
                  </span>
                  <span className="row-sub">{p.tagline}</span>
                  <span className="row-meta">
                    <b>{p.price}</b> · {p.duration}
                  </span>
                </span>
                <Icon name="next" size={20} />
              </button>
            </li>
          ))}
          {!packages.length ? <li className="empty">No packages match “{q}”.</li> : null}
        </ul>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.name ?? "Service"}>
        {open ? (
          <div className="svc-sheet">
            <span className="row-icon big">
              <Icon name={categoryIcon(open.slug)} size={26} />
            </span>
            <h2>{open.name}</h2>
            <div className="facts">
              <span>
                <b>{priceLabel(open)}</b>
                Price
              </span>
              <span>
                <b>{open.durationMin} min</b>
                Length
              </span>
              <span>
                <b>{open.paymentMode === "ONLINE_ONLY" ? "Online" : open.paymentMode === "CLINIC_ONLY" ? "At clinic" : "Online or clinic"}</b>
                Payment
              </span>
            </div>
            <p className="lead">{open.summary}</p>
            {open.highlights.length ? (
              <ul className="ticks">
                {open.highlights.map((h) => (
                  <li key={h}>
                    <Icon name="check" size={18} />
                    {h}
                  </li>
                ))}
              </ul>
            ) : null}
            {open.eligibilityNote ? <p className="note">{open.eligibilityNote}</p> : null}
            {open.preVisit ? (
              <p className="note">
                <b>Before your visit: </b>
                {open.preVisit}
              </p>
            ) : null}
            <button
              className="btn primary block"
              onClick={() => {
                const slug = open.slug;
                setOpen(null);
                nav.book(slug);
              }}
            >
              Choose a time
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

function Chip({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button className={`chip ${on ? "on" : ""}`} onClick={onClick} aria-pressed={on}>
      {label}
    </button>
  );
}
