"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** The page frame. On the home page the frame drops its card styling so the video hero can run edge to edge. */
export function ShellFrame({ children }: { children: React.ReactNode }) {
  const home = usePathname() === "/";
  return <div className={home ? "shell home" : "shell"}>{children}</div>;
}

/**
 * Site header: sticks to the top on every page and gains a soft shadow once the visitor scrolls.
 */
export function TopBar({ children }: { children: React.ReactNode }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return <header className={`topbar sticky${solid ? " solid" : ""}`}>{children}</header>;
}
