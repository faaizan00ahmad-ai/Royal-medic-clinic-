"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: number;
}

/**
 * Pill navigation with the prototype's mobile menu toggle.
 * The toggle comes before the links in the DOM, so Tab goes from the toggle into the open menu.
 * While the menu is open, focus is kept inside it (toggle + links); Esc closes it and returns
 * focus to the toggle.
 */
export function NavLinks({ items, id, label }: { items: NavItem[]; id: string; label: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
        return;
      }
      if (e.key !== "Tab" || !nav.current || !btn.current) return;
      const links = Array.from(nav.current.querySelectorAll<HTMLElement>("a[href]"));
      const ring: HTMLElement[] = [btn.current, ...links];
      const i = ring.indexOf(document.activeElement as HTMLElement);
      if (i === -1) return;
      const next = e.shiftKey ? (i - 1 + ring.length) % ring.length : (i + 1) % ring.length;
      e.preventDefault();
      ring[next]?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const isOn = (href: string) =>
    href === "/" || href === "/admin" ? pathname === href : pathname.startsWith(href);
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="menubtn"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        style={{ order: 2 }}
      >
        <Icon name="menu" size={22} />
      </button>
      <nav ref={nav} className={`pillnav${open ? " open" : ""}`} id={id} aria-label={label}>
        {items.map((it) => (
          <Link
            key={it.href}
            href={it.href}
            className={isOn(it.href) ? "on" : undefined}
            aria-current={isOn(it.href) ? "page" : undefined}
          >
            <Icon name={it.icon} /> {it.label}
            {it.badge ? (
              <span className="navbadge" aria-label={`${it.badge} new`}>
                {it.badge}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
    </>
  );
}
