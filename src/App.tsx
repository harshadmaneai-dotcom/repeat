import { useEffect } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";
import { AppShell } from "./components/layout/AppShell";
import { TodayPage } from "./pages/Today";
import { CalendarPage } from "./pages/Calendar";
import { StatsPage } from "./pages/Stats";
import { DisciplinesPage } from "./pages/Disciplines";
import { SettingsPage } from "./pages/Settings";
import { AuthPage } from "./pages/Auth";
import { WaterPage } from "./pages/trackers/Water";
import { MealsPage } from "./pages/trackers/Meals";
import { MeditationPage } from "./pages/trackers/Meditation";
import { ReadingPage } from "./pages/trackers/Reading";
import { SleepPage } from "./pages/Sleep";
import { DisciplineTrackerPage } from "./pages/trackers/Generic";
import { useSession } from "./lib/auth";
import { pathFromKivoUrl } from "./lib/deepLink";

function BootScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="app-bg" aria-hidden="true" />
      <img
        src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
        alt="Kivo"
        width={56}
        height={56}
        className="h-14 w-14 animate-pulse rounded-[18px]"
      />
    </div>
  );
}

/** Opens the session shown in a tapped notification. */
function useTimerDeepLink() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const open = (url?: string | null) => {
      const path = pathFromKivoUrl(url);
      if (path) navigate(path, { replace: true });
    };
    void NativeApp.getLaunchUrl()
      .then((result) => open(result?.url))
      .catch(() => undefined);
    let remove: (() => void) | null = null;
    void NativeApp.addListener("appUrlOpen", (event) => open(event.url)).then((handle) => {
      remove = () => void handle.remove();
    });
    return () => remove?.();
  }, [navigate]);
}

export default function App() {
  const { status } = useSession();
  useTimerDeepLink();

  if (status === "loading") return <BootScreen />;
  if (status === "needs-auth") return <AuthPage />;

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<TodayPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="disciplines" element={<DisciplinesPage />} />
        <Route path="disciplines/folder/:folderId" element={<DisciplinesPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="water" element={<WaterPage />} />
        <Route path="meals" element={<MealsPage />} />
        <Route path="meditation" element={<MeditationPage />} />
        <Route path="reading" element={<ReadingPage />} />
        <Route path="sleep" element={<SleepPage />} />
        <Route path="discipline/:id" element={<DisciplineTrackerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
