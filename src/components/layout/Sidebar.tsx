"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bot,
  LayoutDashboard,
  ListOrdered,
  PlusCircle,
  ReceiptText,
  Settings,
  UserPlus,
} from "lucide-react";
import { EqubLogo } from "@/components/brand/EqubLogo";

/** Equb navigation. Adapted from the Velzon vertical sidebar (single level, no demo apps). */
const sections = [
  {
    title: "Savings",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { label: "My Equbs", href: "/equbs", icon: ListOrdered },
      { label: "Create Equb", href: "/equbs/new", icon: PlusCircle },
      { label: "Join Equb", href: "/join", icon: UserPlus },
      { label: "Transactions", href: "/transactions", icon: ReceiptText },
    ],
  },
  {
    title: "Assist",
    items: [
      { label: "AI Assistant", href: "/assistant", icon: Bot },
      { label: "Notifications", href: "/notifications", icon: Bell },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/equbs") return pathname === "/equbs" || (/^\/equbs\/[^/]+/.test(pathname) && pathname !== "/equbs/new");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Sidebar({ onNavigate, unreadCount = 0 }: { onNavigate?: () => void; unreadCount?: number }) {
  const pathname = usePathname();
  return (
    <aside className="fixed top-0 left-0 z-40 flex h-screen w-[15.5rem] flex-col bg-[var(--eq-navy)] text-white">
      <div className="flex h-[4.25rem] shrink-0 items-center px-6">
        <Link href="/dashboard" className="no-underline" onClick={onNavigate} aria-label="Equb home">
          <EqubLogo light />
        </Link>
      </div>
      <nav className="sidebar-scroll flex-1 overflow-y-auto px-3 pb-6" aria-label="Main">
        {sections.map((section) => (
          <div key={section.title} className="mb-2">
            <p className="mb-1 px-3 pt-4 text-[0.6875rem] font-semibold tracking-[0.12em] text-[#7f8e9c] uppercase">
              {section.title}
            </p>
            <ul className="m-0 list-none p-0">
              {section.items.map(({ label, href, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href} className="mb-0.5">
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-3 rounded-md px-3 py-2.5 text-[0.8438rem] no-underline transition-colors ${
                        active
                          ? "bg-white/[0.07] font-medium text-white before:absolute before:top-2 before:bottom-2 before:left-0 before:w-[0.1875rem] before:rounded-full before:bg-[var(--eq-gold)] before:content-['']"
                          : "text-[var(--eq-sidebar-text)] hover:bg-white/[0.04] hover:text-white"
                      }`}
                    >
                      <Icon size={17} aria-hidden />
                      <span className="flex-1">{label}</span>
                      {href === "/notifications" && unreadCount > 0 && (
                        <span className="rounded-full bg-[var(--eq-gold)] px-1.5 text-[0.625rem] font-semibold text-[var(--eq-navy)]">
                          {unreadCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 px-6 py-4 text-[0.6875rem] leading-relaxed text-[#7f8e9c]">
        Hackathon prototype. Solana <strong className="text-white/80">devnet</strong> and Chapa{" "}
        <strong className="text-white/80">test mode</strong> only — no real funds.
      </div>
    </aside>
  );
}
