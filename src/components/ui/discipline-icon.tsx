import {
  Activity,
  Bike,
  BookOpen,
  Brain,
  Coffee,
  Droplets,
  Dumbbell,
  Flower2,
  Footprints,
  HeartPulse,
  Leaf,
  Moon,
  Music2,
  NotebookPen,
  PencilLine,
  Sparkles,
  Sun,
  Sunrise,
  Target,
  Timer,
  Utensils,
  Waves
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
  bike: Bike
};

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
