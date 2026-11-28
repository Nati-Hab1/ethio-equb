"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import SolanaProvider from "@/components/wallet/SolanaProvider";

/** Authenticated app shell (Velzon vertical layout, Equb navigation). */
export default function DashboardLayout({ children, unreadCount }: { children: React.ReactNode; unreadCount: number }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onResize = () => window.innerWidth >= 1280 && setMobileOpen(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <SolanaProvider>
      <div className="min-h-screen bg-[var(--eq-bg)]">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">
          Skip to content
        </a>
        <div className="hidden lg:block">
          <Sidebar unreadCount={unreadCount} />
        </div>
        {mobileOpen && (
          <>
            <div className="fixed inset-y-0 left-0 z-50 lg:hidden">
              <Sidebar unreadCount={unreadCount} onNavigate={() => setMobileOpen(false)} />
            </div>
            <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
          </>
        )}
        <div className="flex min-h-screen flex-col lg:ml-[15.5rem]">
          <Header unreadCount={unreadCount} onToggleSidebar={() => setMobileOpen((v) => !v)} />
          <main id="main" className="mx-auto w-full max-w-[80rem] flex-1 px-4 py-5 sm:px-6">
            {children}
          </main>
          <Footer />
        </div>
      </div>
    </SolanaProvider>
  );
}
