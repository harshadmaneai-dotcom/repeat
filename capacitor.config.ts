import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.repeat.tracker",
  appName: "Repeat",
  webDir: "dist",
  backgroundColor: "#151517",
  android: { backgroundColor: "#151517", allowMixedContent: false },
  plugins: {
    SplashScreen: { backgroundColor: "#151517", showSpinner: false }
  }
};

export default config;
