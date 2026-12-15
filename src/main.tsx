import React from "react";
import ReactDOM from "react-dom/client";

import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import Providers from "./Providers.tsx";

import "./index.css";
import { activateDiscordLogging, registerGlobalErrorHandlers } from "./utils/error.ts";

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
registerGlobalErrorHandlers();
