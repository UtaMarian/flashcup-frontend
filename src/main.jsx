import React from "react";
import ReactDOM from "react-dom/client";
import "flag-icons/css/flag-icons.min.css";
import "./styles/animations.css";
import "./styles/trophyCabinet.css";
import "./styles/playerCard.css";
// Last, so utilities win ties exactly as with the old runtime CDN (which appended its <style> at the end of <head>).
import "./styles/tailwind.css";
import App from "./app/App.jsx";
import { I18nProvider } from "./i18n.jsx";

// Bundle is in: nudge the cold-start loader (index.html) forward.
window.FlashLoader?.setProgress(0.55);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </React.StrictMode>
);
