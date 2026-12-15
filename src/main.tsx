import React from "react";
import ReactDOM from "react-dom/client";

import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import Providers from "./Providers.tsx";

import "./index.css";
import {
  activateDiscordLogging,
  isStaleChunkErrorMessage,
  safeSerializeErrorArg,
  tryReloadForStaleChunk,
} from "./utils/error.ts";

// biome-ignore lint/style/noNonNullAssertion:
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Providers>
      <HelmetProvider>
        <App />
      </HelmetProvider>
    </Providers>
  </React.StrictMode>,
);

activateDiscordLogging();

// Automatically recover open tabs when a new deployment replaces hashed lazy-loaded chunks
window.addEventListener("vite:preloadError", (event) => {
  if (tryReloadForStaleChunk()) {
    event.preventDefault();
  }
});

// Log unhandled errors
window.addEventListener("error", (event) => {
  const msg = String(event.message ?? "");
  if (isStaleChunkErrorMessage(msg) && tryReloadForStaleChunk()) {
    return;
  }
  console.error("Unhandled error:", event.message, event.filename, event.lineno);
});

window.addEventListener("unhandledrejection", (event) => {
  if (event.reason === undefined || event.reason === null) {
    return;
  }
  const serialized = safeSerializeErrorArg(event.reason);
  if (isStaleChunkErrorMessage(serialized) && tryReloadForStaleChunk()) {
    event.preventDefault();
    return;
  }
  console.error("Unhandled rejection:", event.reason);
});
