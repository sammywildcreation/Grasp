import type { ReactNode } from "react";
import { SettingsChrome } from "@/components/SettingsChrome";

/** Settings: the page frame (header, section tabs, body) around every section. See `components/SettingsChrome.tsx`. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsChrome>{children}</SettingsChrome>;
}
