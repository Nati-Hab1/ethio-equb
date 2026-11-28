"use client";

import Link from "next/link";
import { Bell, Menu } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { useWallet } from "@solana/wallet-adapter-react";
import { publicSolanaConfig, shortAddress } from "@/lib/solana/config";

type HeaderProps = { onToggleSidebar?: () => void; unreadCount?: number };

/** Top bar: network badge, wallet status, notifications, Clerk account menu. */
export default function Header({ onToggleSidebar, unreadCount = 0 }: HeaderProps) {
  const { publicKey, connected } = useWallet();
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--eq-border)] bg-white/95 backdrop-blur">
      <div className="flex h-[4rem] items-center justify-between gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[var(--eq-text)] hover:bg-[var(--eq-primary-soft)] lg:hidden"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        <div className="hidden lg:block" />

        <div className="flex items-center gap-2 sm:gap-3">
          <span
            className="hidden items-center gap-1.5 rounded-full border border-[var(--eq-border)] px-2.5 py-1 text-[0.6875rem] font-medium text-[var(--eq-muted)] sm:inline-flex"
            title="Solana network used for on-chain Equbs"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--eq-gold)]" aria-hidden />
            Solana {publicSolanaConfig.cluster}
          </span>
          <Link
            href="/settings#wallet"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--eq-border)] px-2.5 py-1 text-[0.6875rem] font-medium text-[var(--eq-text)] no-underline hover:border-[var(--eq-primary)]"
            title={connected && publicKey ? publicKey.toBase58() : "No wallet connected"}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-[var(--eq-primary)]" : "bg-[#b8bec5]"}`}
              aria-hidden
            />
            {connected && publicKey ? shortAddress(publicKey.toBase58()) : "Wallet not connected"}
          </Link>
          <Link
            href="/notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-md text-[var(--eq-text)] hover:bg-[var(--eq-primary-soft)]"
            aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ""}`}
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--eq-danger)] px-1 text-[0.625rem] font-semibold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Link>
          <UserButton />
        </div>
      </div>
    </header>
  );
}
