"use client";

import { usePathname } from "next/navigation";
import SiteFooter from "./site-footer";

/**
 * App-wide footer for non-marketing pages. The marketing home renders its own
 * SiteFooter, so this stays hidden at `/`.
 */
export default function AppFooter() {
  const pathname = usePathname();
  if (pathname === "/") return null;
  return <SiteFooter />;
}