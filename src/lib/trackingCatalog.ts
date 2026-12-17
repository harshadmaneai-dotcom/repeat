import type { TrackingType } from "./types";

export interface TrackingTypeOption {
  value: TrackingType;
  label: string;
  example: string;
}

export const TRACKING_TYPE_OPTIONS: TrackingTypeOption[] = [
  { value: "numeric", label: "Quantity", example: "Count pages, reps, or glasses." },
  { value: "event", label: "Event", example: "Mark that something happened." },
  { value: "duration", label: "Duration", example: "Record how long it took." },
  { value: "timer", label: "Timer", example: "Start and stop a live session." },
  { value: "custom", label: "Flexible amount", example: "Log an amount and a note." },
  { value: "moment", label: "Moment of the day", example: "Save a time, like waking up." }
];

export interface UnitOption {
  value: string;
  label: string;
}

export const UNIT_OPTIONS: Record<TrackingType, UnitOption[]> = {
  numeric: [
    { value: "pages", label: "Pages" },
    { value: "reps", label: "Reps" },
    { value: "glasses", label: "Glasses" },
    { value: "ml", label: "Millilitres (mL)" },
    { value: "min", label: "Minutes" },
    { value: "sessions", label: "Sessions" },
    { value: "km", label: "Kilometres (km)" },
    { value: "steps", label: "Steps" }
  ],
  event: [
    { value: "sessions", label: "Sessions" },
    { value: "entries", label: "Entries" },
    { value: "meals", label: "Meals" }
  ],
  duration: [
    { value: "min", label: "Minutes" },
    { value: "hr", label: "Hours" },
    { value: "sessions", label: "Sessions" }
  ],
  timer: [
    { value: "min", label: "Minutes" },
    { value: "sessions", label: "Sessions" }
  ],
  custom: [
    { value: "units", label: "Units" },
    { value: "pages", label: "Pages" },
    { value: "reps", label: "Reps" },
    { value: "min", label: "Minutes" }
  ],
  moment: [{ value: "entries", label: "Times" }]
};

export const CUSTOM_UNIT_VALUE = "__custom_unit__";

export const PREVIEW_VALUES: Record<string, number> = {
  pages: 7,
  reps: 10,
  glasses: 8,
  ml: 250,
  min: 20,
  hr: 2,
  sessions: 1,
  km: 5,
  steps: 5000,
  meals: 1,
  entries: 1,
  units: 7
};

export function trackingLabel(type: TrackingType): string {
  return TRACKING_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? "Quantity";
}

export function trackingExample(type: TrackingType): string {
  return TRACKING_TYPE_OPTIONS.find((option) => option.value === type)?.example ?? "";
}

export function unitLabel(type: TrackingType, unit: string): string {
  return UNIT_OPTIONS[type].find((option) => option.value === unit)?.label ?? unit;
}

export function unitIsSuggested(type: TrackingType, unit: string): boolean {
  return UNIT_OPTIONS[type].some((option) => option.value === unit);
}

export function defaultUnitFor(type: TrackingType): string {
  return UNIT_OPTIONS[type][0]?.value ?? "units";
}

export function previewValueFor(unit: string): number {
  return PREVIEW_VALUES[unit] ?? 7;
}

/** Short text such as "7 pages" used inside the form preview. */
export function previewAmountText(type: TrackingType, unit: string): string {
  const value = PREVIEW_VALUES[unit] ?? 7;
  if (unit === "pages") return `${value} pages`;
  if (unit === "min") return `${value} minutes`;
  if (unit === "hr") return `${value} hours`;
  if (unit === "ml") return `${value} mL`;
  if (unit === "reps") return `${value} reps`;
  if (unit === "glasses") return `${value} glasses`;
  if (unit === "steps") return `${value} steps`;
  if (unit === "km") return `${value} km`;
  const label = UNIT_OPTIONS[type].find((option) => option.value === unit)?.label.toLowerCase() ?? unit;
  return `${value} ${label}`;
}
