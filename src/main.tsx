import "@fontsource-variable/inter";
import "./index.css";
import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import { SessionProvider } from "./lib/auth";
import { ToastProvider } from "./components/ui/toast";

/**
 * Android Font Size grows text without changing the CSS viewport width. Measure a
 * hidden 16px line and expose the rendered scale so layouts can stack their columns.
 * Display Size already changes the viewport, which CSS media queries handle.
 */
function installTextScaleProbe() {
  const probe = document.createElement("span");
  probe.textContent = "Mg";
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;white-space:nowrap;font-size:16px;line-height:1;padding:0;border:0;";
  document.body.appendChild(probe);

  let last = "";
  const measure = () => {
    const height = probe.getBoundingClientRect().height;
    const scale = height > 0 ? height / 16 : 1;
    const tier = scale >= 1.55 ? "xlarge" : scale >= 1.18 ? "large" : "normal";
    if (tier === last) return;
    last = tier;
    document.documentElement.dataset.textScale = tier;
    document.documentElement.style.setProperty("--text-scale", scale.toFixed(3));
  };

  measure();
  window.addEventListener("resize", measure);
  window.addEventListener("pageshow", measure);
  window.visualViewport?.addEventListener("resize", measure);
  document.addEventListener("visibilitychange", measure);
  void document.fonts?.ready.then(measure).catch(() => undefined);
}

installTextScaleProbe();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HashRouter>
      <SessionProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </SessionProvider>
    </HashRouter>
  </React.StrictMode>
);
