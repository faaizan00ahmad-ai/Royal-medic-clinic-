"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** The page frame. On the home page the frame drops its card styling so the video hero can run edge to edge. */
export function ShellFrame({ children }: { children: React.ReactNode }) {
  const home = usePathname() === "/";
  return <div className={home ? "shell home" : "shell"}>{children}</div>;
}

/**
 * Site header. On the home page it is fixed and transparent over the video hero,
 * and turns solid once the visitor scrolls. Everywhere else it is the normal header.
 */
export function TopBar({ children }: { children: React.ReactNode }) {
  const home = usePathname() === "/";
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    if (!home) return;
    const on = () => setSolid(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [home]);
  const cls = home ? `topbar over${solid ? " solid" : ""}` : "topbar";
  return <header className={cls}>{children}</header>;
}
