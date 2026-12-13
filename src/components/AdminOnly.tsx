import type { ReactNode } from "react";
import type { LocaleKey } from "@/locales";

/** Local builds have no team administrator role; settings are owned by the local user. */
export function AdminOnly({ children }: { children: ReactNode; note?: LocaleKey }) {
  return children;
}
