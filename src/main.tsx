import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { initNativeShell } from "./lib/native";
import { captureInstallPrompt } from "./lib/installPrompt";

// App Store / Play Store : liens entrants, bouton retour Android (sans effet sur le web).
initNativeShell();
// Android : Chrome propose l'installation très tôt, une seule fois. On la garde pour le guide.
captureInstallPrompt();

createRoot(document.getElementById("root")!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
