import { useState } from "react";

export function usePreference(key: string, fallback: string) {
  const name = "repoready." + key;
  const [value, set] = useState(() => {
    try {
      return localStorage.getItem(name) ?? fallback;
    } catch {
      return fallback;
    }
  });
  return [
    value,
    (next: string) => {
      set(next);
      try {
        localStorage.setItem(name, next);
      } catch {
        /* Session-only when storage is blocked. */
      }
    },
  ] as const;
}
