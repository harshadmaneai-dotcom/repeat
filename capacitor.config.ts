import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.repeat.tracker",
  appName: "Kivo",
  webDir: "dist",
  backgroundColor: "#151517",
  android: {
    backgroundColor: "#151517",
    allowMixedContent: false,
    // Android 15+ draws the WebView under the status bar and gesture bar.
    // This keeps the WebView clear of them so no content is covered.
    adjustMarginsForEdgeToEdge: "auto"
  },
  plugins: {
    SplashScreen: { backgroundColor: "#151517", showSpinner: false }
  }
};

export default config;
