import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { router } from "./lib/router";
import { ActiveSessionProvider } from "./context/ActiveSessionContext";
import { AuthProvider } from "./context/AuthContext";
import { GlobalErrorBoundary } from "./components/GlobalErrorBoundary";
import { GymSettingsProvider } from "./context/GymSettingsContext";
// Before `./index.css` on purpose. The stylesheet reads `--cronos-*` custom properties, and
// a generated sheet that lands after it is a sheet that resolves to its fallback for a
// frame. Module scope, not an effect, so it is there before the first paint.
import "./design/installDesignTokens";
import "./index.css";
import "./styles/text-scale.css";
import { registerServiceWorker } from "./lib/pwa/registerServiceWorker";
import { initPwaInstallCapture } from "./lib/pwa/installPrompt";
import { installChunkRecoveryListeners } from "./lib/pwa/chunkRecovery";

// The shell that starts without a connection. Not in development: a cached
// module is a module that does not hot-reload.
if (import.meta.env.DEV && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  const RELOAD_FLAG = "cronos:dev-worker-cleared";
  navigator.serviceWorker.getRegistrations().then(async (registrations) => {
    if (registrations.length === 0) return;
    await Promise.all(registrations.map((one) => one.unregister()));
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    if (!sessionStorage.getItem(RELOAD_FLAG)) {
      sessionStorage.setItem(RELOAD_FLAG, "1");
      location.reload();
    }
  });
}
registerServiceWorker({ enabled: !import.meta.env.DEV });
initPwaInstallCapture();

// Browser extensions (and some embedded webviews) reject with this message when
// their content script cannot reach a background page. It is external noise the
// app cannot act on, so it is swallowed silently instead of surfacing as an
// unhandled rejection in the console. Rejections we caused still reach the
// error boundary and the logger untouched.
if (typeof window !== "undefined") {
  installChunkRecoveryListeners();
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
          ? reason
          : "";
    if (message.includes("Could not establish connection. Receiving end does not exist")) {
      event.preventDefault();
    }
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <GlobalErrorBoundary>
      <AuthProvider>
        {/* Outside the router because `AppShell` reads it, and the shell is a
            descendant of the router rather than an ancestor. */}
        <ActiveSessionProvider>
          {/* Also outside: the set logger needs the bar weight on first paint, and
              onboarding renders it before the router has anything to show. */}
          <GymSettingsProvider>
            <RouterProvider router={router} />
          </GymSettingsProvider>
        </ActiveSessionProvider>
      </AuthProvider>
    </GlobalErrorBoundary>
  </React.StrictMode>
);