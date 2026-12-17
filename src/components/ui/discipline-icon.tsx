import {
  Activity,
  Beer,
  Bike,
  BookOpen,
  Brain,
  Cigarette,
  Coffee,
  Cookie,
  CupSoda,
  Droplets,
  Dumbbell,
  Flower2,
  Footprints,
  HeartPulse,
  Leaf,
  MonitorSmartphone,
  Moon,
  Music2,
  NotebookPen,
  PencilLine,
  Sparkles,
  Sun,
  Sunrise,
  Target,
  Timer,
  Tv,
  Utensils,
  Waves,
  Wine
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const DISCIPLINE_ICONS: Record<string, LucideIcon> = {
  droplets: Droplets,
  utensils: Utensils,
  "flower-2": Flower2,
  "book-open": BookOpen,
  dumbbell: Dumbbell,
  activity: Activity,
  brain: Brain,
  coffee: Coffee,
  footprints: Footprints,
  "heart-pulse": HeartPulse,
  leaf: Leaf,
  moon: Moon,
  "music-2": Music2,
  "notebook-pen": NotebookPen,
  "pencil-line": PencilLine,
  sparkles: Sparkles,
  sun: Sun,
  sunrise: Sunrise,
  target: Target,
  timer: Timer,
  waves: Waves,
  bike: Bike,
  smoking: Cigarette,
  alcohol: Wine,
  beer: Beer,
  tea: Coffee,
  "sugary-drinks": CupSoda,
  snacks: Cookie,
  "screen-time": MonitorSmartphone,
  tv: Tv
};

export interface DisciplineIconMeta {
  name: string;
  aliases: string[];
}

export const DISCIPLINE_ICON_META: Record<string, DisciplineIconMeta> = {
  droplets: { name: "Water drop", aliases: ["water", "hydration", "drink"] },
  utensils: { name: "Meal", aliases: ["food", "eat", "forks"] },
  "flower-2": { name: "Flower", aliases: ["meditation", "calm", "mindfulness"] },
  "book-open": { name: "Open book", aliases: ["reading", "study", "pages"] },
  dumbbell: { name: "Dumbbell", aliases: ["exercise", "workout", "gym", "fitness"] },
  activity: { name: "Activity", aliases: ["pulse", "movement", "exercise"] },
  brain: { name: "Brain", aliases: ["mind", "learning", "focus", "study"] },
  coffee: { name: "Coffee cup", aliases: ["coffee", "caffeine", "cup"] },
  footprints: { name: "Footprints", aliases: ["steps", "walk", "walking"] },
  "heart-pulse": { name: "Heart pulse", aliases: ["health", "heart", "cardio"] },
  leaf: { name: "Leaf", aliases: ["nature", "habit", "plant"] },
  moon: { name: "Moon", aliases: ["sleep", "bedtime", "night"] },
  "music-2": { name: "Music note", aliases: ["music", "listen", "play"] },
  "notebook-pen": { name: "Notebook", aliases: ["journal", "write", "notes"] },
  "pencil-line": { name: "Pencil", aliases: ["writing", "draw", "notes"] },
  sparkles: { name: "Sparkles", aliases: ["magic", "habit", "shine"] },
  sun: { name: "Sun", aliases: ["morning", "day", "light"] },
  sunrise: { name: "Sunrise", aliases: ["wake up", "morning"] },
  target: { name: "Target", aliases: ["goal", "focus", "aim"] },
  timer: { name: "Timer", aliases: ["clock", "time", "stopwatch"] },
  waves: { name: "Waves", aliases: ["calm", "water", "breathe"] },
  bike: { name: "Bicycle", aliases: ["cycling", "ride", "exercise"] },
  smoking: { name: "Cigarette", aliases: ["smoking", "smoke", "quit smoking", "nicotine", "vape"] },
  alcohol: { name: "Wine glass", aliases: ["alcohol", "wine", "drinking", "quit alcohol", "bar"] },
  beer: { name: "Beer mug", aliases: ["alcohol", "beer", "drinking", "pub"] },
  tea: { name: "Tea cup", aliases: ["tea", "chai", "hot drink", "caffeine"] },
  "sugary-drinks": { name: "Sugary drink", aliases: ["soda", "soft drink", "sugar", "cola", "sugary drinks"] },
  snacks: { name: "Snack", aliases: ["snacks", "cookie", "junk food", "sugar", "sweets"] },
  "screen-time": { name: "Screen time", aliases: ["phone", "device", "mobile", "screen", "social media"] },
  tv: { name: "Television", aliases: ["tv", "screen time", "watch", "television"] }
};

function normalizeSearch(value: string): string {
  return value
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function iconName(name: string): string {
  return DISCIPLINE_ICON_META[name]?.name ?? name.replace(/-/g, " ");
}

/** Filters by readable name and aliases. Every word in the query must match. */
export function searchDisciplineIcons(query: string): string[] {
  const tokens = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return DISCIPLINE_ICON_NAMES.filter((name) => {
    if (!tokens.length) return true;
    const meta = DISCIPLINE_ICON_META[name];
    const haystack = normalizeSearch([iconName(name), ...(meta?.aliases ?? []), name].join(" "));
    return tokens.every((token) => haystack.includes(token));
  });
}

export const DISCIPLINE_ICON_NAMES = Object.keys(DISCIPLINE_ICONS);

export function DisciplineIcon({
  name,
  size = 18,
  className,
  color
}: {
  name: string;
  size?: number;
  className?: string;
  color?: string;
}) {
  const Icon = DISCIPLINE_ICONS[name] ?? Sparkles;
  return <Icon size={size} strokeWidth={1.8} className={className} style={color ? { color } : undefined} aria-hidden="true" />;
}
