"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useStore } from "@/lib/store";
import { EntryForm } from "./EntryForm";
import { EntrySheet } from "./EntrySheet";
import { LevelCard } from "./LevelCard";
import { LevelUpOverlay } from "./LevelUpOverlay";
import { LoginScreen } from "./LoginScreen";

const NAV = [
  { href: "/", label: "ตัวละคร", icon: "🧙" },
  { href: "/journey", label: "เส้นทาง", icon: "🗺️" },
  { href: "/log", label: "บันทึก", icon: "📜" },
  { href: "/map", label: "แผนที่", icon: "🧭" },
  { href: "/achievements", label: "Badge", icon: "🏅" },
];

export function Shell({ children }: { children: ReactNode }) {
  const s = useStore();
  const path = usePathname();
  const nav = [...NAV, { href: "/manage", label: "จัดการ", icon: "⚙️" }];

  if (s.auth === "checking") {
    return (
      <div className="flex h-[100dvh] items-center justify-center">
        <div className="pixel animate-pulse text-xs text-muted">LOADING…</div>
      </div>
    );
  }
  if (s.auth === "out") return <LoginScreen />;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-3 py-2">
          <Link href="/" className="pixel shrink-0 text-[11px] text-gold glow-gold">
            MY<span className="text-ink">LEVEL</span>
          </Link>
          <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto px-2 [scrollbar-width:none]">
            {nav.map((n) => {
              const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm transition ${
                    active ? "bg-accent-soft text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  <span>{n.icon}</span>
                  <span className="hidden sm:inline">{n.label}</span>
                </Link>
              );
            })}
          </nav>
          <button
            onClick={() => {
              if (confirm("ออกจากระบบในเครื่องนี้?")) void s.logout();
            }}
            className="shrink-0 rounded-lg px-2 py-1.5 text-xs text-muted hover:text-ink"
            title="ออกจากระบบ"
            aria-label="ออกจากระบบ"
          >
            🚪
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 pt-4 pb-28">
        {s.error ? (
          <div className="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">โหลดข้อมูลไม่สำเร็จ: {s.error}</div>
        ) : !s.data || !s.history ? (
          <div className="flex h-[60dvh] items-center justify-center">
            <div className="pixel animate-pulse text-xs text-muted">LOADING…</div>
          </div>
        ) : (
          children
        )}
      </main>

      {s.canEdit && s.data && (
        <button
          onClick={() => s.open({ kind: "form", entry: null })}
          className="pulse-ring fixed right-5 bottom-6 z-30 flex size-14 items-center justify-center rounded-full bg-gold text-3xl font-bold text-bg shadow-xl"
          aria-label="เพิ่มรายการ"
        >
          +
        </button>
      )}

      {s.data && s.history && s.sheet?.kind === "entry" && <EntrySheet id={s.sheet.id} />}
      {s.data && s.history && s.sheet?.kind === "form" && <EntryForm entry={s.sheet.entry} initialTypeId={s.sheet.typeId} />}
      {s.data && s.history && s.sheet?.kind === "level" && <LevelCard scope={s.sheet.scope} level={s.sheet.level} />}

      <LevelUpOverlay />

      {s.toast && (
        <div className="float-up fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-line bg-panel px-4 py-2 text-sm shadow-xl">{s.toast}</div>
      )}
    </>
  );
}
