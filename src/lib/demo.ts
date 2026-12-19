// Public portfolio demo: the backend says whether demo mode is on and which shared accounts exist.
import { api } from "./api";

export interface DemoInfo {
  enabled: boolean;
  password: string | null;
  accounts: { role: string; name: string; email: string }[];
}

let cached: Promise<DemoInfo> | null = null;

/** Cached for the page's lifetime. A failure resolves as "not a demo" and is retried next call. */
export function demoInfo(): Promise<DemoInfo> {
  cached ??= api.get<DemoInfo>("/demo/info").catch(() => {
    cached = null;
    return { enabled: false, password: null, accounts: [] };
  });
  return cached;
}
