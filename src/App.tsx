import { Navigate, Route, Routes } from "react-router-dom";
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

function BootScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="app-bg" aria-hidden="true" />
      <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-[18px] bg-[#2ee6b6] text-[18px] font-bold text-[#06251e]">
        R
      </div>
    </div>
  );
}

export default function App() {
  const { status } = useSession();

  if (status === "loading") return <BootScreen />;
  if (status === "needs-auth") return <AuthPage />;

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<TodayPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="disciplines" element={<DisciplinesPage />} />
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
