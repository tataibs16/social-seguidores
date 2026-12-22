import { useEffect } from "react";
import { useLocation } from "wouter";
import { track } from "../lib/tracking";

export function usePageTracking() {
  const [location] = useLocation();

  useEffect(() => {
    if (location === "/") {
      track("page_view", { route: location });
    }
  }, [location]);
}
