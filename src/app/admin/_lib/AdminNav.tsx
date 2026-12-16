"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: IconName;
  group: string;
  badge?: number;
}

/**
 * Admin sidebar: links grouped by job (Today, Patients, Clinic setup, System).
 * Desktop: always visible on the left. Phone: a menu button opens it as a drawer;
 * Esc closes it and returns focus to the button.
 */
export function AdminNav({ items }: { items: AdminNavItem[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const isOn = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));
  const groups = [...new Set(items.map((i) => i.group))];
  const current = items.find((i) => isOn(i.href));
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="admmenu"
        aria-expanded={open}
        aria-controls="anav"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="menu" size={20} /> {open ? "Close menu" : (current?.label ?? "Menu")}
      </button>
      <nav id="anav" className={`admnav${open ? " open" : ""}`} aria-label="Admin">
        {groups.map((g) => (
          <div className="admgroup" key={g}>
            <p className="admgroup-t">{g}</p>
            {items
              .filter((i) => i.group === g)
              .map((it) => (
                <Link
                  key={it.href}
                  href={it.href}
                  className={isOn(it.href) ? "on" : undefined}
                  aria-current={isOn(it.href) ? "page" : undefined}
                >
                  <Icon name={it.icon} /> <span>{it.label}</span>
                  {it.badge ? (
                    <span className="navbadge" aria-label={`${it.badge} new`}>
                      {it.badge}
                    </span>
                  ) : null}
                </Link>
              ))}
          </div>
        ))}
      </nav>
    </>
  );
}
