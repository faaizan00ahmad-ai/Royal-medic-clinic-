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
  directionsNote,
  pending = false,
}: {
  src: string | null;
  address: string;
  directions: string;
  /** How to find the clinic, shown on the static location card when no map is configured. */
  directionsNote?: string;
  /** Address not confirmed yet: show the note only, with no map or directions links. */
  pending?: boolean;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (readConsent()?.maps) setShow(true);
    const on = (e: Event) => setShow((e as CustomEvent<ConsentState>).detail.maps);
    window.addEventListener(CONSENT_EVENT, on);
    return () => window.removeEventListener(CONSENT_EVENT, on);
  }, []);

  if (pending)
    return (
      <div className="mapbox mapbox-static card">
        <div>
          <p style={{ margin: "0 0 6px", fontWeight: 650 }}>Opening in Dublin</p>
          <p className="small mut" style={{ margin: 0 }}>
            {directionsNote ??
              "We are finalising our Dublin premises. The full address, map and directions will appear here soon."}
          </p>
        </div>
      </div>
    );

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
    <div className={src ? "mapbox card" : "mapbox mapbox-static card"}>
      <div>
        <p style={{ margin: "0 0 6px", fontWeight: 650 }}>{address}</p>
        <p className="small mut" style={{ margin: "0 0 12px" }}>
          {src
            ? "Loading the map lets Google set cookies."
            : (directionsNote ?? "Use the links below for directions.")}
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
          {src ? null : (
            <a
              className="btn ghost sm"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open in Google Maps
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
