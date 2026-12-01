import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import {
  applyThemeAttributes,
  readStoredDark,
  readStoredTheme,
} from "./lib/theme";
import { installSpotlightTracking } from "./lib/spotlight";
import { App } from "./App";
import { Admin } from "./admin/Admin";

applyThemeAttributes(readStoredTheme(), readStoredDark());
installSpotlightTracking();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {location.pathname === "/admin" ||
    location.pathname.startsWith("/admin/") ? (
      <Admin />
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
