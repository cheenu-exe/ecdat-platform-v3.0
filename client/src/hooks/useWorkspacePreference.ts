import { useEffect, useState } from "react";

export function useWorkspacePreference<T extends string | number | boolean>(
  key: string, fallback: T, validate: (value: unknown) => value is T,
) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem("ecdat-ui:" + key);
      const parsed: unknown = raw === null ? fallback : JSON.parse(raw);
      return validate(parsed) ? parsed : fallback;
    } catch { return fallback; }
  });
  useEffect(() => {
    try { localStorage.setItem("ecdat-ui:" + key, JSON.stringify(value)); } catch { /* Preferences are optional. */ }
  }, [key, value]);
  return [value, setValue] as const;
}
