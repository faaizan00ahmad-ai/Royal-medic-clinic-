"use client";
import { useEffect, useRef, useState } from "react";

export interface VideoSource {
  src: string;
  type: string;
}

type Conn = { saveData?: boolean; effectiveType?: string };

/** Autoplay only where it is cheap and welcome: wide screen, fast connection, no Save-Data, no reduced motion. */
function mayAutoplay(): boolean {
  const c = (navigator as Navigator & { connection?: Conn }).connection;
  if (c?.saveData) return false;
  if (c?.effectiveType && c.effectiveType !== "4g") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return window.matchMedia("(min-width: 800px)").matches;
}

/**
 * Decorative background video for the home hero, with a visible pause/play control (WCAG 2.2.2).
 * Nothing is downloaded until the video is allowed to play: the <source>s are attached only
 * then. On desktop that happens after page load, when the browser is idle; on phones, slow
 * connections, Save-Data and reduced motion the poster stays and the visitor can press play.
 * The poster (a separate preloaded image) is therefore always the LCP element.
 */
export function HeroVideo({ sources }: { sources: VideoSource[] }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [shown, setShown] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    if (!mayAutoplay()) return;
    let idle = 0;
    let timer = 0;
    const go = () => {
      const w = window as Window & {
        requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      };
      if (w.requestIdleCallback) idle = w.requestIdleCallback(() => setLoad(true), { timeout: 4000 });
      else timer = window.setTimeout(() => setLoad(true), 1500);
    };
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    return () => {
      window.removeEventListener("load", go);
      const w = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idle) w.cancelIdleCallback?.(idle);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  // Once sources are attached, (re)load and play.
  useEffect(() => {
    const v = ref.current;
    if (!load || !v) return;
    v.load();
    v.play().catch(() => setPlaying(false));
  }, [load]);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (!load) {
      setLoad(true);
      return;
    }
    if (v.paused) v.play().catch(() => setPlaying(false));
    else v.pause();
  };

  return (
    <>
      <video
        ref={ref}
        className={shown ? "on" : undefined}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
        onPlaying={() => setShown(true)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      >
        {load ? sources.map((s) => <source key={s.src} src={s.src} type={s.type} />) : null}
      </video>
      {ready ? (
        <button
          type="button"
          className="vctl"
          onClick={toggle}
          aria-label={playing ? "Pause background video" : "Play background video"}
        >
          {playing ? (
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
              <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"
                fill="currentColor"
              />
            </svg>
          )}
        </button>
      ) : null}
    </>
  );
}
