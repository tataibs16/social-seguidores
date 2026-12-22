import { createRoot } from "react-dom/client";
import App from "./App";
import { captureUtmsFromUrl, injectFrontParam, injectFunnelUtm, injectOrganicFallback } from "./lib/utm-storage";
import "./index.css";

// Capture raw URL search BEFORE any injections for diagnostic logging.
try { sessionStorage.setItem("vy_raw_url_search", window.location.search || ""); } catch { /* ignore */ }

captureUtmsFromUrl();
injectOrganicFallback();
injectFrontParam("v3");
injectFunnelUtm("funilv3");

createRoot(document.getElementById("root")!).render(<App />);
