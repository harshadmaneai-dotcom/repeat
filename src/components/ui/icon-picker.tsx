import { useMemo, useState } from "react";
import { DISCIPLINE_ICON_NAMES, DisciplineIcon, iconName, searchDisciplineIcons } from "./discipline-icon";
import { SearchField } from "./search-field";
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
  const trimmed = query.trim();

  return (
    <div>
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder="Search icons, like smoking, tea, or screen time"
        label="Search icons"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] leading-snug text-white/35">
        <span>Selected: <span className="text-white/65">{selectedLabel}</span></span>
        <span>
          {trimmed ? `${results.length} of ${DISCIPLINE_ICON_NAMES.length} icons` : `${DISCIPLINE_ICON_NAMES.length} icons`}
        </span>
      </div>
      {results.length ? (
        <div className="mt-2 flex max-h-64 flex-wrap gap-1.5 overflow-y-auto overscroll-contain rounded-2xl border border-white/[0.06] bg-black/10 p-2">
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
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => onChange(name)}
                className={cn(
                  "pressable flex h-9 w-9 items-center justify-center rounded-xl border",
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
        <div className="mt-2 rounded-2xl border border-dashed border-white/[0.09] px-4 py-5 text-center text-[11.5px] leading-5 text-white/35">
          <p>No icons match “{trimmed}”. Try “coffee”, “alcohol”, or “phone”.</p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="pressable mt-2 rounded-full border border-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-white/60 hover:text-white"
          >
            Clear search
          </button>
        </div>
      )}
    </div>
  );
}
