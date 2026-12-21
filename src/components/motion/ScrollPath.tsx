"use client";

import { Children, useEffect, useRef, type ReactNode } from "react";

export type PathKind = "orb" | "ecg" | "cube";

const NS = "http://www.w3.org/2000/svg";
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const TOP = 44;

/**
 * A scroll path: a line that follows the reader down the section, swooping across from one side to
 * the other between cards, with a traveller at its tip.
 * - orb: a glossy 3D orb with the medical cross, a dotted trail and a ripple at each card
 * - ecg: a heart-monitor trace on grid paper that beats each time it crosses the page
 * - cube: a small 3D cube in the logo colours that rolls along the path
 * The cards are ordinary server-rendered content. Without JavaScript, or for visitors who prefer
 * reduced motion, they show as a plain list and nothing moves.
 */
export function ScrollPath({
  kind,
  head,
  children,
  ordered = true,
  label,
  className = "",
}: {
  kind: PathKind;
  head?: ReactNode;
  children: ReactNode;
  ordered?: boolean;
  label?: string;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const items = Children.toArray(children);
  const List = ordered ? "ol" : "ul";

  useEffect(() => {
    const wrap = wrapRef.current;
    const stage = stageRef.current;
    const fx = fxRef.current;
    if (!wrap || !stage || !fx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const blocks = Array.from(stage.querySelectorAll<HTMLElement>(".sp-block"));
    if (blocks.length < 2) return;
    wrap.classList.add("sp-live");

    // Build the moving parts once; React does not render inside .sp-fx.
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "sp-svg");
    const ghost = document.createElementNS(NS, "path");
    ghost.setAttribute("class", "sp-ghost");
    const main = document.createElementNS(NS, "path");
    main.setAttribute("class", "sp-main");
    svg.append(ghost, main);
    fx.append(svg);
    const el = (cls: string, html = "") => {
      const e = document.createElement("div");
      e.className = cls;
      e.innerHTML = html;
      fx.append(e);
      return e;
    };
    const shadow = kind === "ecg" ? null : el("sp-shadow");
    const ring = kind === "orb" ? el("sp-ring") : null;
    const tip =
      kind === "orb"
        ? el("sp-orbtip", '<div class="sp-ball"></div><div class="sp-cross"></div>')
        : kind === "cube"
          ? el("sp-cubewrap", `<div class="sp-cubebody">${"<i></i>".repeat(6)}</div>`)
          : el("sp-spark");
    const cross = tip.querySelector<HTMLElement>(".sp-cross");
    const ball = tip.querySelector<HTMLElement>(".sp-ball");
    const cube = tip.querySelector<HTMLElement>(".sp-cubebody");
    const bpm = wrap.querySelector<HTMLElement>("[data-bpm]");

    let len = 1;
    // The path measured once per build: points every STEP px of length (see build).
    const STEP = 12;
    let xs = new Float32Array(1);
    let ys = new Float32Array(1);
    const pointAt = (at: number) => {
      const f = Math.max(0, Math.min(at / STEP, xs.length - 1));
      const i = Math.floor(f);
      const j = Math.min(i + 1, xs.length - 1);
      const t = f - i;
      const x0 = xs[i] ?? 0;
      const y0 = ys[i] ?? 0;
      return { x: x0 + ((xs[j] ?? x0) - x0) * t, y: y0 + ((ys[j] ?? y0) - y0) * t };
    };
    let beatAt: number[] = [];
    let blockAt: number[] = [];
    let cur = 0;
    const lit = new Set<number>();

    const build = () => {
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      const mob = W < 640;
      const L = Math.max(30, W * (mob ? 0.06 : 0.045));
      const R = W - L;
      let side = blocks[0]?.classList.contains("r") ? L : R;
      // Start below the heading, so the traveller never covers it.
      let d = `M ${side} ${TOP} `;
      const beats: number[] = [];
      blocks.forEach((b, i) => {
        const nx = blocks[i + 1];
        if (!nx) return;
        const y = (b.offsetTop + b.offsetHeight + nx.offsetTop) / 2;
        const to = side === L ? R : L;
        const dir = Math.sign(to - side);
        if (kind === "ecg") {
          const rad = 36;
          const mid = (side + to) / 2;
          const u = (mob ? 8 : 14) * dir;
          d +=
            `V ${y - rad} Q ${side} ${y} ${side + dir * rad} ${y} H ${mid - 3 * u} ` +
            `l ${u} -10 l ${u} 10 l ${u * 0.6} 0 l ${u * 0.7} -64 l ${u * 0.8} 96 l ${u * 0.7} -44 l ${u} 12 ` +
            `H ${to - dir * rad} Q ${to} ${y} ${to} ${y + rad} `;
          beats.push(y);
        } else {
          const gap = nx.offsetTop - (b.offsetTop + b.offsetHeight);
          const h = Math.min(150, gap / 2 + 80);
          d += `V ${y - h} C ${side} ${y} ${to} ${y} ${to} ${y + h} `;
        }
        side = to;
      });
      d += `V ${H}`;
      ghost.setAttribute("d", d);
      main.setAttribute("d", d);
      len = main.getTotalLength() || 1;
      if (kind !== "orb") main.style.strokeDasharray = `${len}`;
      // Measure the path once into a table (each getPointAtLength call walks the whole path, so
      // calling it in loops or on every frame blocked the page for seconds), then answer every lookup
      // from the table. `top` is the running maximum of y, so the search stays correct where the
      // ECG trace dips back up.
      const n = Math.ceil(len / STEP) + 1;
      xs = new Float32Array(n);
      ys = new Float32Array(n);
      const top = new Float32Array(n);
      let maxY = -Infinity;
      for (let i = 0; i < n; i++) {
        const pt = main.getPointAtLength(Math.min(len, i * STEP));
        xs[i] = pt.x;
        ys[i] = pt.y;
        maxY = Math.max(maxY, pt.y);
        top[i] = maxY;
      }
      const idxAtY = (yy: number) => {
        let lo = 0;
        let hi = n - 1;
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          if ((top[m] ?? Infinity) < yy) lo = m + 1;
          else hi = m;
        }
        return lo;
      };
      beatAt = beats.map((y) => {
        let best = 0;
        let bd = Infinity;
        const end = idxAtY(y + 40);
        for (let i = idxAtY(y - 40); i <= end; i++) {
          const dd = Math.abs((xs[i] ?? 0) - W / 2);
          if (dd < bd) {
            bd = dd;
            best = i;
          }
        }
        return Math.min(1, (best * STEP) / len);
      });
      blockAt = blocks.map((b) => Math.min(1, (idxAtY(b.offsetTop + b.offsetHeight * 0.3) * STEP) / len));
    };

    // Round dots every 18px up to the orb, then nothing, so the trail only shows behind it.
    const dotsUpTo = (at: number) => {
      const n = Math.floor(at / 18);
      return n > 0 ? `${"0 18 ".repeat(n)}0 1000000` : "0 1000000";
    };

    const draw = (p: number) => {
      const at = len * p;
      const pt = pointAt(at);
      const ah = pointAt(Math.min(len, at + 8));
      const ang = (Math.atan2(ah.y - pt.y, ah.x - pt.x) * 180) / Math.PI;
      const pos = `translate(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px)`;
      wrap.style.setProperty("--p", p.toFixed(4));
      if (kind === "orb") main.style.strokeDasharray = dotsUpTo(at);
      else main.style.strokeDashoffset = `${len * (1 - p)}`;
      tip.style.transform = pos;
      // Fade the traveller in once the reader starts into the section.
      tip.style.opacity = String(clamp(p * 25));
      if (shadow) shadow.style.opacity = String(clamp(p * 25));
      if (shadow) shadow.style.transform = pos;
      if (cross) cross.style.transform = `rotate(${ang + 90}deg) rotateX(${p * 900}deg)`;
      if (ball) ball.style.transform = `rotate(${p * 1440}deg)`;
      if (cube)
        cube.style.transform = `rotateX(${p * 720}deg) rotateY(${ang + p * 360}deg) rotateZ(${p * 180}deg)`;
      if (kind === "ecg") {
        const near = beatAt.some((b) => Math.abs(p - b) < 0.012);
        wrap.classList.toggle("sp-beat", near);
        if (bpm) bpm.textContent = String(near ? 96 : Math.round(68 + p * 10));
      }
      blocks.forEach((b, i) => {
        const on = p >= (blockAt[i] ?? 1) - 0.05;
        if (on && !lit.has(i) && ring) {
          ring.style.setProperty("--at", pos);
          ring.classList.remove("go");
          void ring.offsetWidth;
          ring.classList.add("go");
        }
        if (on) lit.add(i);
        else lit.delete(i);
        b.classList.toggle("on", on);
      });
    };

    // Only animate while the section is on screen and the page is moving: the tip glides toward the
    // scroll position, then the loop stops until the next scroll (no work while the reader is still).
    let raf = 0;
    let visible = false;
    const loop = () => {
      raf = 0;
      if (dirty) return; // not measured yet (the near-observer builds it first)
      const box = stage.getBoundingClientRect();
      const target = clamp((window.innerHeight * 0.55 - box.top) / box.height);
      cur += (target - cur) * 0.12;
      if (Math.abs(target - cur) < 0.0005) cur = target;
      draw(cur);
      if (cur !== target) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const onScroll = () => {
      if (visible) kick();
    };
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) kick();
    });
    io.observe(stage);
    window.addEventListener("scroll", onScroll, { passive: true });
    // Build (measure) the path only once the reader is within a screen of it, and again after a
    // resize: sections far down the page cost nothing while the page loads.
    let near = false;
    let dirty = true;
    const ensureBuilt = () => {
      if (!dirty || !near) return false;
      build();
      dirty = false;
      return true;
    };
    const ro = new ResizeObserver(() => {
      dirty = true;
      if (ensureBuilt()) kick();
    });
    ro.observe(stage);
    const nearIo = new IntersectionObserver(
      (entries) => {
        near = entries.some((e) => e.isIntersecting);
        if (!ensureBuilt()) return;
        // Start where the reader already is (e.g. after a reload part-way down).
        const box = stage.getBoundingClientRect();
        cur = clamp((window.innerHeight * 0.55 - box.top) / box.height);
        draw(cur);
      },
      { rootMargin: "100% 0px" },
    );
    nearIo.observe(stage);

    return () => {
      io.disconnect();
      nearIo.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
      fx.replaceChildren();
      wrap.classList.remove("sp-live", "sp-beat");
      blocks.forEach((b) => b.classList.remove("on"));
    };
  }, [kind, items.length]);

  return (
    <div ref={wrapRef} className={`sp sp-${kind} ${className}`.trim()}>
      {kind === "ecg" ? (
        <div className="sp-monitor" aria-hidden="true">
          <span className="sp-heart">♥</span>
          <b data-bpm>72</b> BPM
        </div>
      ) : null}
      {head ? <div className="sp-head">{head}</div> : null}
      <div ref={stageRef} className="sp-stage">
        <div ref={fxRef} className="sp-fx" aria-hidden="true" />
        <List className="sp-list" aria-label={label}>
          {items.map((c, i) => (
            <li key={i} className={`sp-block ${i % 2 ? "l" : "r"}`}>
              <div className="sp-card">{c}</div>
            </li>
          ))}
        </List>
      </div>
    </div>
  );
}
