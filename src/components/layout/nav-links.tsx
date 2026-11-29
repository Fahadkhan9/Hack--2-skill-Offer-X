"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "./nav-config";

/** Marks the current page with aria-current so screen readers announce it. */
export function NavLinks({ items, unread }: { items: NavItem[]; unread: number }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    pathname === href || (pathname.startsWith(`${href}/`) && !items.some((i) => i.href !== href && i.href.startsWith(href) && pathname.startsWith(i.href)));
  return (
    <ul className="flex flex-wrap gap-1 md:flex-col">
      {items.map((item) => {
        const active = isActive(item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                active ? "bg-brand-700 text-white" : "text-slate-800 hover:bg-slate-200"
              }`}
            >
              {item.label}
              {item.href === "/notifications" && unread > 0 && (
                <span className={`rounded-full px-2 text-xs font-bold ${active ? "bg-white text-brand-800" : "bg-red-700 text-white"}`}>
                  {unread}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
