import { useEffect } from "react";
import { track } from "../lib/tracking";

export function usePageTracking() {
  useEffect(() => {
    track("page_view", { route: window.location.pathname });
  }, []);
}
