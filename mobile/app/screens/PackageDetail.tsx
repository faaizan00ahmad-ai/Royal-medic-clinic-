import type { Catalogue, Package } from "../api";
import { useBack } from "../main";
import { telHref } from "../format";
import { Icon, TopBar, openExternal, openWeb } from "../ui";

/** A package's details. Packages are arranged with the clinic (as on the website), not booked online. */
export function PackageDetail({ p, cat, onClose }: { p: Package; cat: Catalogue; onClose: () => void }) {
  useBack(() => {
    onClose();
    return true;
  });
  const phone = cat.clinic.phones[0];
  return (
    <div className="overlay slide-in">
      <TopBar title="Package" onBack={onClose} />
      <div className="overlay-body">
        <div className="pkg-hero">
          {p.tier ? <span className={`tier ${p.tier.toLowerCase()}`}>{p.tier}</span> : null}
          <h2>{p.name}</h2>
          <p>{p.tagline}</p>
          <div className="facts light">
            <span>
              <b>{p.price}</b>
              Price
            </span>
            <span>
              <b>{p.duration}</b>
              Visit
            </span>
          </div>
        </div>
        <div className="pad">
          {p.intro.map((t) => (
            <p key={t} className="lead">
              {t}
            </p>
          ))}
          {p.variants.length ? (
            <div className="card">
              <h3>Options</h3>
              {p.variants.map((v) => (
                <div className="kv" key={v.label}>
                  <span>{v.label}</span>
                  <b>{v.price}</b>
                </div>
              ))}
            </div>
          ) : null}
          {p.included.map((g, i) => (
            <div className="card" key={i}>
              <h3>{g.title ?? "What's included"}</h3>
              <ul className="ticks">
                {g.items.map((it) => (
                  <li key={it}>
                    <Icon name="check" size={18} />
                    {it}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="cta-bar">
        <p className="cta-note">We'll contact you to arrange a time.</p>
        <div className="cta-row">
          {phone ? (
            <button className="btn ghost" onClick={() => openExternal(telHref(phone))}>
              <Icon name="phone" size={18} /> Call
            </button>
          ) : null}
          <button className="btn primary grow" onClick={() => void openWeb(`/contact?package=${p.slug}#message`)}>
            Request this package
          </button>
        </div>
      </div>
    </div>
  );
}
