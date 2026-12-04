"use client";

import { useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Docs heading with an id and a copyable `#` section link. */
export default function DocsHeading({
  id,
  level = 2,
  children,
}: {
  id: string;
  level?: 2 | 3;
  children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  async function onClick(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    const url = `${window.location.origin}${window.location.pathname}#${id}`;
    window.history.replaceState(null, "", `#${id}`);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — hash navigation still works.
    }
    document.getElementById(id)?.scrollIntoView();
  }

  const link = (
    <a
      href={`#${id}`}
      onClick={onClick}
      aria-label="Copy link to this section"
      className={cn(
        "ml-2 inline-block align-middle font-normal no-underline transition-opacity",
        copied
          ? "text-green-600 opacity-100 dark:text-green-300"
          : "text-ink-subtle opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-link",
      )}
    >
      {copied ? "✓" : "#"}
    </a>
  );

  if (level === 3) {
    return (
      <h3 id={id} className="group scroll-mt-20">
        {children}
        {link}
      </h3>
    );
  }

  return (
    <h2 id={id} className="group scroll-mt-20">
      {children}
      {link}
    </h2>
  );
}