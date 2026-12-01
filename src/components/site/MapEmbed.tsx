"use client";
import { useEffect, useState } from "react";
import { CONSENT_EVENT, readConsent, writeConsent, type ConsentState } from "@/lib/consent";

/**
 * Click-to-load Google Map. Auto-loads only with "maps" consent; otherwise shows a
 * placeholder with the address and a directions link (no consent needed for a link).
 */
export function MapEmbed({
  src,
  address,
  directions,
}: {
  src: string | null;
  address: string;
  directions: string;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (readConsent()?.maps) setShow(true);
    const on = (e: Event) => setShow((e as CustomEvent<ConsentState>).detail.maps);
    window.addEventListener(CONSENT_EVENT, on);
    return () => window.removeEventListener(CONSENT_EVENT, on);
  }, []);

  if (show && src)
    return (
      <div className="mapbox">
        <iframe
          title="Map showing Royal Medics Clinic"
          src={src}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </div>
    );

  return (
    <div className="mapbox card">
      <div>
        <p style={{ margin: "0 0 6px", fontWeight: 650 }}>{address}</p>
        <p className="small mut" style={{ margin: "0 0 12px" }}>
          {src ? "Loading the map lets Google set cookies." : "Map not configured yet."}
        </p>
        <div className="row" style={{ justifyContent: "center" }}>
          {src ? (
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => writeConsent({ analytics: readConsent()?.analytics ?? false, maps: true })}
            >
              Load map
            </button>
          ) : null}
          <a className="btn sm" href={directions} target="_blank" rel="noopener noreferrer">
            Get directions
          </a>
        </div>
      </div>
    </div>
  );
}
