"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: number;
}

/** Pill navigation with the prototype's mobile menu toggle. */
export function NavLinks({ items, id, label }: { items: NavItem[]; id: string; label: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const isOn = (href: string) =>
    href === "/" || href === "/admin" ? pathname === href : pathname.startsWith(href);
  return (
    <>
      <nav className={`pillnav${open ? " open" : ""}`} id={id} aria-label={label}>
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
      <button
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
    </>
  );
}
