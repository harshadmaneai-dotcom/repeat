import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { BarChart3, CalendarDays, Layers, Settings, Sun } from "lucide-react";
import { db } from "../../lib/db";
import { cn } from "../../lib/utils";
import { disciplinePath, withoutSleepCompanion } from "../../lib/nav";
import { rememberScroll, savedScroll } from "../../lib/scrollMemory";
import { DisciplineIcon } from "../ui/discipline-icon";
import { UpdateBanner } from "./UpdateBanner";
import { ActiveSessionNotifier } from "./ActiveSessionNotifier";

const NAV = [
  { to: "/", label: "Today", icon: Sun, end: true },
  { to: "/calendar", label: "Calendar", icon: CalendarDays, end: false },
  { to: "/stats", label: "Stats", icon: BarChart3, end: false },
  { to: "/disciplines", label: "Disciplines", icon: Layers, end: false }
];

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <img
        src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
        alt="Kivo"
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-[13px] shadow-[0_10px_28px_-14px_rgba(126,90,255,0.95)]"
      />
      {!compact ? (
        <div className="min-w-0 leading-tight">
          <p className="text-[16px] font-semibold tracking-[-0.01em] text-white">Kivo</p>
          <p className="text-[10px] leading-snug tracking-[0.02em] text-white/35">Consistency beats intensity.</p>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell() {
  const location = useLocation();
  const bottomNavRef = useRef<HTMLElement>(null);
  const pathRef = useRef(location.pathname);
  const disciplines = useLiveQuery(
    () => db.disciplines.orderBy("sortOrder").toArray(),
    [],
    []
  );
  const enabled = withoutSleepCompanion(
    disciplines.filter((discipline) => discipline.enabled && !discipline.archivedAt)
  );

  // Keep each screen's scroll position, so opening a Quick Log shortcut and
  // coming back to Today lands exactly where the user left it.
  useEffect(() => {
    const onScroll = () => rememberScroll(pathRef.current, window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    pathRef.current = location.pathname;
    window.scrollTo(0, savedScroll(location.pathname));
  }, [location.pathname]);

  // The bottom nav grows when large text wraps a label. Keep page clear of it.
  useEffect(() => {
    const node = bottomNavRef.current;
    if (!node) return;
    const update = () => {
      document.documentElement.style.setProperty("--bottom-nav-height", `${Math.ceil(node.getBoundingClientRect().height)}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-dvh">
      <div className="app-bg" aria-hidden="true" />

      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/[0.05] bg-[#151517]/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="min-w-0 flex-1"><Logo /></div>
        <NavLink
          to="/settings"
          aria-label="Settings"
          className={cn(
            "pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/[0.07] hover:text-white",
            location.pathname === "/settings" && "bg-white/[0.07] text-white"
          )}
        >
          <Settings size={17} />
        </NavLink>
      </header>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-white/[0.06] bg-[#17171a]/80 px-4 py-6 backdrop-blur-xl lg:flex">
        <div className="px-2">
          <Logo />
        </div>

        <nav aria-label="Main" className="mt-8 space-y-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "pressable flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                  isActive ? "bg-white/[0.07] text-white" : "text-white/45 hover:bg-white/[0.04] hover:text-white/80"
                )
              }
            >
              <item.icon size={17} strokeWidth={1.8} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-7 flex-1 overflow-y-auto">
          <p className="px-3 text-[11px] font-medium text-white/35">Disciplines</p>
          <div className="mt-2 space-y-0.5">
            {enabled.map((discipline) => (
              <NavLink
                key={discipline.id}
                to={disciplinePath(discipline.id)}
                className={({ isActive }) =>
                  cn(
                    "pressable flex items-center gap-2.5 rounded-xl px-3 py-2 text-[12.5px] transition-colors",
                    isActive ? "bg-white/[0.06] text-white" : "text-white/40 hover:bg-white/[0.04] hover:text-white/75"
                  )
                }
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.05]">
                  <DisciplineIcon name={discipline.icon} size={13} color={discipline.color} />
                </span>
                <span className="truncate">{discipline.name}</span>
              </NavLink>
            ))}
          </div>
        </div>

        <div className="mt-4 border-t border-white/[0.06] pt-3">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              cn(
                "pressable flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[13px] font-medium transition-colors",
                isActive ? "bg-white/[0.07] text-white" : "text-white/40 hover:bg-white/[0.04] hover:text-white/80"
              )
            }
          >
            <Settings size={16} strokeWidth={1.8} />
            Settings
          </NavLink>
          <p className="mt-3 px-3 text-[10px] text-white/20">Kivo v{__APP_VERSION__} · local-first</p>
        </div>
      </aside>

      <main className="mx-auto w-full max-w-5xl px-4 pb-safe pt-5 sm:px-6 lg:max-w-6xl lg:pl-[280px] lg:pr-8 lg:pt-10">
        <div key={location.pathname} className="animate-page">
          <Outlet />
        </div>
      </main>

      <nav
        ref={bottomNavRef}
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-[#17171a]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        <div className="nav-grid mx-auto grid max-w-md grid-cols-4">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "pressable flex min-w-0 flex-col items-center gap-1 px-1 py-2.5 text-center text-[10px] font-medium leading-tight transition-colors",
                  isActive ? "text-[#b98cff]" : "text-white/35 hover:text-white/60"
                )
              }
            >
              <item.icon
                size={20}
                strokeWidth={1.7}
                className={cn(
                  "shrink-0 transition-transform duration-300 ease-[var(--ease-soft)]",
                  (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)) && "-translate-y-0.5"
                )}
              />
              {item.label}
              {/* A small dot marks the open tab. It fades in, so the bar stays calm. */}
              <span
                aria-hidden="true"
                className={cn(
                  "h-1 w-1 rounded-full bg-current transition-opacity duration-300",
                  (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to))
                    ? "animate-dot opacity-100"
                    : "opacity-0"
                )}
              />
            </NavLink>
          ))}
        </div>
      </nav>

      <UpdateBanner />
      <ActiveSessionNotifier />
    </div>
  );
}
