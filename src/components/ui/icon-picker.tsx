import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { DISCIPLINE_ICON_NAMES, DisciplineIcon, iconName, searchDisciplineIcons } from "./discipline-icon";
import { Input } from "./field";
import { cn } from "../../lib/utils";

export function IconPicker({
  value,
  onChange
}: {
  value: string;
  onChange: (name: string) => void;
}) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchDisciplineIcons(query), [query]);
  const selectedLabel = iconName(value);

  return (
    <div>
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search icons, like smoking, tea, or screen time"
          aria-label="Search icons"
          className="pl-9"
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] leading-snug text-white/35">
        <span>Selected: <span className="text-white/65">{selectedLabel}</span></span>
        <span>{DISCIPLINE_ICON_NAMES.length} icons</span>
      </div>
      {results.length ? (
        <div className="mt-2 flex max-h-64 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-white/[0.06] bg-black/10 p-2">
          {results.map((name) => {
            const selected = value === name;
            const label = iconName(name);
            return (
              <button
                key={name}
                type="button"
                aria-label={label}
                aria-pressed={selected}
                title={label}
                onClick={() => onChange(name)}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl border transition-colors",
                  selected
                    ? "border-white/30 bg-white/[0.12] text-white"
                    : "border-white/[0.06] bg-white/[0.02] text-white/45 hover:border-white/[0.14] hover:text-white/85"
                )}
              >
                <DisciplineIcon name={name} size={16} />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-2 rounded-2xl border border-dashed border-white/[0.09] px-4 py-5 text-center text-[11.5px] text-white/35">
          No icons match “{query}”. Try “coffee”, “alcohol”, or “phone”.
        </div>
      )}
    </div>
  );
}
