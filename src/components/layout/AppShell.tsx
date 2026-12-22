"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Settings, LogOut, Menu, X, Search, LifeBuoy, ExternalLink, ChevronRight } from "lucide-react";
import { PLACES, GROUPS } from "@/components/crm/places";
import GlobalSearch from "@/components/crm/GlobalSearch";
import NotificationBell from "@/components/crm/NotificationBell";
import HelpBeacon from "@/components/crm/HelpBeacon";

/**
 * The menu follows the work, in the order it matters now: what needs me, the
 * schools, the students, what we send. Pages nobody has used yet are under
 * More, not removed. See components/crm/places for the list itself.
 *
 * Only More starts closed. Dan could not find Deals on 12 Nov 2026 because its
 * section was shut, so the sections that hold daily work never start that way.
 */
const DEFAULT_COLLAPSED = ["more"];
const COLLAPSE_KEY = "crm-menu-closed-v2";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname          = usePathname();
  const { data: session } = useSession();
  const [open, setOpen]   = useState(false);
  const [collapsed, setCollapsed] = useState<string[]>(DEFAULT_COLLAPSED);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(COLLAPSE_KEY);
      if (saved) setCollapsed(JSON.parse(saved));
    } catch {}
  }, []);
  function toggleSection(label: string) {
    setCollapsed(prev => {
      const next = prev.includes(label) ? prev.filter(l => l !== label) : [...prev, label];
      try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }
  const isAdmin = (session?.user as { crmRole?: string } | undefined)?.crmRole === "ADMIN";
  const nav = PLACES.filter(p => p.group !== undefined && (!p.adminOnly || isAdmin));

  function isActive(href: string) {
    const place = PLACES.find(p => p.href === href);
    return [href, ...(place?.covers ?? [])].some(h => pathname === h || pathname.startsWith(`${h}/`));
  }

  const userName  = (session?.user as { name?: string } | undefined)?.name ?? "";
  const userEmail = session?.user?.email ?? "";
  const userInitial = (userName[0] ?? userEmail[0] ?? "A").toUpperCase();

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-6 pt-6 pb-5">
        <img src="/vantage-logo.svg" alt="Vantage Career" className="h-7 w-auto object-contain" />
      </div>

      {/* User chip */}
      {session?.user && (
        <div className="mx-3 mb-3 rounded-xl overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }}>
          <div className="flex items-center gap-3 px-3 py-3">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-display font-bold"
              style={{ background: "rgba(255,255,255,0.15)", color: "white", fontSize: "0.9375rem" }}
            >
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              {userName && (
                <p className="text-[13px] font-semibold truncate leading-tight text-white">{userName}</p>
              )}
              <p className="text-[11px] truncate leading-tight mt-0.5" style={{ color: "rgba(255,255,255,0.42)" }}>
                {isAdmin ? "CRM Admin" : "Member"} · {userEmail}
              </p>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <NotificationBell />
              <button
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                style={{ color: "rgba(255,255,255,0.35)" }}
                title="Sign out"
                onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; e.currentTarget.style.color = "rgba(255,255,255,0.8)"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "rgba(255,255,255,0.35)"; }}
              >
                <LogOut size={13} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search trigger */}
      <div className="px-3 pb-3">
        <button
          onClick={() => { setOpen(false); window.dispatchEvent(new Event("crm-search-open")); }}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
          style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.8)" }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = "#ffffff"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = "rgba(255,255,255,0.8)"; }}
        >
          <Search size={12} />
          <span className="flex-1 text-left">Find anything</span>
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded" style={{ background: "rgba(255,255,255,0.08)", opacity: 0.7 }}>⌘K</kbd>
        </button>
      </div>

      {/* Nav */}
      {/* SidebarContent renders twice (desktop aside + mobile drawer), so this
          carries a label but no id — a duplicate id would be its own defect. */}
      <nav aria-label="Main" className="flex-1 px-3 py-1 overflow-y-auto scrollbar-thin space-y-2.5">
        {GROUPS.map(group => {
          const items = nav.filter(p => p.group === group.key);
          if (!items.length) return null;
          const shut = !!group.key && collapsed.includes(group.key) && !items.some(p => isActive(p.href));
          return (
            <div key={group.key || "top"}>
              {group.label && (
                <button onClick={() => toggleSection(group.key)} aria-expanded={!shut}
                  className="w-full flex items-center justify-between px-3 py-1.5 mt-1" style={{ color: "rgba(255,255,255,0.72)" }}>
                  <span className="text-xs font-semibold">{group.label}</span>
                  <ChevronRight size={13} className={`transition-transform ${shut ? "" : "rotate-90"}`} aria-hidden="true" />
                </button>
              )}
              <div className="space-y-0.5" style={shut ? { display: "none" } : undefined}>
                {items.map(({ href, label, does, icon: Icon }) => (
                  <Link key={href} href={href} title={does} onClick={() => setOpen(false)}
                    aria-current={isActive(href) ? "page" : undefined}
                    className={`sidebar-link ${isActive(href) ? "active" : "inactive"}`}>
                    <Icon size={15} className="flex-shrink-0" style={{ opacity: isActive(href) ? 1 : 0.8 }} />
                    <span>{label}</span>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom: LMS + Settings */}
      <div className="px-3 py-3 border-t border-white/10 space-y-0.5">
        <button
          onClick={async () => {
            const win = window.open("", "_blank");
            try {
              const res = await fetch("/api/crm/lms-bridge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetUrl: "/admin" }) });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                win?.close();
                alert(`LMS bridge error (${res.status}): ${data.error ?? "unknown"}`);
                return;
              }
              const { url } = data;
              if (win && url) win.location.href = url;
              else { win?.close(); alert(`No URL returned. Data: ${JSON.stringify(data)}`); }
            } catch (e) { win?.close(); alert(`LMS bridge failed: ${e}`); }
          }}
          className="sidebar-link inactive w-full text-left"
        >
          <ExternalLink size={15} className="flex-shrink-0" style={{ opacity: 0.7 }} />
          Open LMS
        </button>
        <a
          href="https://networking.vantagecareer.co"
          target="_blank"
          rel="noreferrer"
          onClick={() => setOpen(false)}
          className="sidebar-link inactive w-full text-left"
        >
          <ExternalLink size={15} className="flex-shrink-0" style={{ opacity: 0.7 }} />
          Open Networking CRM
        </a>
        <a
          href="https://grader.vantagecareer.co"
          target="_blank"
          rel="noreferrer"
          onClick={() => setOpen(false)}
          className="sidebar-link inactive w-full text-left"
        >
          <ExternalLink size={15} className="flex-shrink-0" style={{ opacity: 0.7 }} />
          Open Readiness Grader
        </a>
        <Link
          href="/help"
          onClick={() => setOpen(false)}
          className={`sidebar-link ${isActive("/help") ? "active" : "inactive"}`}
        >
          <LifeBuoy size={15} className="flex-shrink-0" style={{ opacity: isActive("/help") ? 1 : 0.7 }} />
          Help Center
        </Link>
        <Link
          href="/settings"
          onClick={() => setOpen(false)}
          className={`sidebar-link ${isActive("/settings") ? "active" : "inactive"}`}
        >
          <Settings size={15} className="flex-shrink-0" style={{ opacity: isActive("/settings") ? 1 : 0.7 }} />
          Settings
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "#f8f6f1" }}>
      {/* Skip link — every page repeats the same sidebar, so a keyboard or
          screen reader user had to tab through all of it to reach the page
          itself. WCAG 2.4.1 (Bypass Blocks). Invisible until focused. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[60] focus:top-3 focus:left-3 focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm focus:font-semibold focus:text-white"
        style={{ background: "#086c64" }}
      >
        Skip to main content
      </a>
      <GlobalSearch />
      {/* Desktop sidebar */}
      <aside
        className="hidden md:flex flex-col w-[240px] shrink-0"
        style={{ background: "linear-gradient(180deg, #086c64 0%, #063b37 100%)" }}
      >
        <SidebarContent />
      </aside>

      {/* Mobile overlay */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside
            className="absolute left-0 top-0 bottom-0 w-[240px] z-50"
            style={{ background: "linear-gradient(180deg, #086c64 0%, #063b37 100%)" }}
          >
            <SidebarContent />
          </aside>
        </div>
      )}

      <HelpBeacon />
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile topbar */}
        <header className="md:hidden flex items-center gap-3 px-4 py-3 bg-white border-b" style={{ borderColor: "#e4e0d6" }}>
          {/* Icon-only, so it needs a name of its own: without one a screen
              reader announces "button" and nothing else. */}
          <button
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={open}
            className="p-1.5 rounded-lg transition-colors"
            style={{ color: "#5a6663" }}
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <img src="/vantage-logo.svg" alt="Vantage Career" className="h-6 w-auto object-contain" />
        </header>
        <main id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto scrollbar-thin">
          {children}
        </main>
      </div>
    </div>
  );
}
