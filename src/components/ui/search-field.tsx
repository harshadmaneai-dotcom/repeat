import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "../../lib/utils";

export function SearchField({
  value,
  onChange,
  placeholder = "Search",
  label,
  className,
  inputClassName,
  autoFocus
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  return (
    <div className={cn("search-field", value && "has-clear", className)}>
      <Search size={16} aria-hidden="true" className="search-field-icon" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        autoFocus={autoFocus}
        className={cn("search-field-input", inputClassName)}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          className="search-field-clear pressable"
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          <X size={14} />
        </button>
      ) : null}
    </div>
  );
}
