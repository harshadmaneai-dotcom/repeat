import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import { ArrowUpRight, Settings2 } from "lucide-react";
import { db } from "../../lib/db";
import { disciplinePath } from "../../lib/nav";
import { normalizeQuickLog, visibleQuickLogDisciplines } from "../../lib/quickLog";
import type { Discipline } from "../../lib/types";
import { Card, SectionHeader } from "../ui/card";
import { DisciplineIcon } from "../ui/discipline-icon";
import { CustomizeQuickLogSheet } from "../settings/CustomizeQuickLogSheet";

export function QuickLog({ disciplines }: { disciplines: Discipline[] }) {
  const stored = useLiveQuery(() => db.settings.get("quickLog"), [], undefined);
  const prefs = normalizeQuickLog(stored?.value);
  const shortcuts = visibleQuickLogDisciplines(disciplines, prefs);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Quick log"
        description="Open a discipline's logging form directly."
        action={
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="pressable inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] text-white/35 transition-colors hover:text-white"
          >
            Customize <Settings2 size={11} />
          </button>
        }
      />

      {shortcuts.length ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {shortcuts.map((discipline) => (
            <Link
              key={discipline.id}
              to={`${disciplinePath(discipline.id)}?log=1`}
              className="pressable group flex min-w-0 items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-2.5 py-3 transition-all hover:border-white/[0.14] hover:bg-white/[0.055]"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${discipline.color}1a`, color: discipline.color }}
              >
                <DisciplineIcon name={discipline.icon} size={14} />
              </span>
              <span className="min-w-0 flex-1 break-words text-[11.5px] font-medium leading-snug text-white/80">
                {discipline.name}
              </span>
              <ArrowUpRight size={12} className="shrink-0 text-white/20 transition-colors group-hover:text-white/55" />
            </Link>
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed border-white/[0.09] px-4 py-5 text-center">
          <p className="text-[12px] text-white/40">Quick Log has no shortcuts shown.</p>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="pressable mt-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-medium text-[#b98cff] hover:text-white"
          >
            Customize Quick Log <ArrowUpRight size={12} />
          </button>
        </div>
      )}

      <CustomizeQuickLogSheet
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        disciplines={disciplines}
        prefs={prefs}
      />
    </Card>
  );
}
