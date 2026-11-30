"use client";
import { useEffect, useRef, useState } from "react";

export interface VideoSource {
  src: string;
  type: string;
}

/**
 * Decorative background video for the home hero, with a visible pause/play control (WCAG 2.2.2).
 * The poster (rendered separately as a priority image) stays the LCP element: the video only
 * starts after hydration, and never by itself when the visitor prefers reduced motion or Save-Data.
 */
export function HeroVideo({ sources, poster }: { sources: VideoSource[]; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    setReady(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (reduced || saveData) return;
    // Start only after the page has loaded, so the poster paints first and the video
    // never competes with it for bandwidth (keeps the poster as the LCP element).
    const start = () =>
      v.play().then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    if (document.readyState === "complete") {
      void start();
      return;
    }
    const onLoad = () => void start();
    window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, []);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  return (
    <>
      <video ref={ref} className={shown ? "on" : undefined} poster={poster} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} onPlaying={() => setShown(true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
        {sources.map((s) => (
          <source key={s.src} src={s.src} type={s.type} />
        ))}
      </video>
      {ready ? (
        <button type="button" className="vctl" onClick={toggle} aria-label={playing ? "Pause background video" : "Play background video"}>
          {playing ? (
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
              <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />
            </svg>
          )}
        </button>
      ) : null}
    </>
  );
}
