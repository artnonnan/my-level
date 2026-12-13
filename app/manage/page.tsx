"use client";

import { useState } from "react";
import { HistoryList } from "@/components/HistoryList";
import { AchievementManager, CurveManager, ProfileForm, TrackManager, Trash, TypeManager } from "@/components/Managers";
import { Empty } from "@/components/ui";
import { useStore } from "@/lib/store";

const TABS = [
  { id: "tracks", label: "🧬 สาย" },
  { id: "types", label: "🧩 ประเภทกิจกรรม" },
  { id: "badges", label: "🏅 Badge" },
  { id: "curve", label: "📐 กติกา Level" },
  { id: "profile", label: "🧙 โปรไฟล์" },
  { id: "history", label: "📜 ประวัติการแก้ไข" },
  { id: "trash", label: "🗑️ ถังขยะ" },
] as const;

export default function ManagePage() {
  const s = useStore();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("tracks");
  if (!s.canEdit) return <Empty>ต้องเข้าโหมดแก้ไขก่อน (กด 🔒 มุมขวาบน)</Empty>;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">⚙️ จัดการ</h1>
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${tab === t.id ? "border-gold bg-gold/15 text-gold" : "border-line bg-card text-muted hover:text-ink"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "tracks" && <TrackManager />}
      {tab === "types" && <TypeManager />}
      {tab === "badges" && <AchievementManager />}
      {tab === "curve" && <CurveManager />}
      {tab === "profile" && <ProfileForm />}
      {tab === "history" && <HistoryList />}
      {tab === "trash" && <Trash />}
    </div>
  );
}
