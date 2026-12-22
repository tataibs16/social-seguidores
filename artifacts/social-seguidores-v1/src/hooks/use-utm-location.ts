import { useLocation } from "wouter";
import { appendUtmsToPath } from "../lib/utm-storage";

// Drop-in replacement para useLocation() do wouter que automaticamente
// preserva UTMs ao navegar entre rotas internas.
export function useUtmLocation(): readonly [string, (path: string) => void] {
  const [location, setLocation] = useLocation();
  const navigate = (path: string) => setLocation(appendUtmsToPath(path));
  return [location, navigate] as const;
}
