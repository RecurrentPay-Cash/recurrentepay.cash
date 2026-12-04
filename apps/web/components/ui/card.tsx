import { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Raised surface. Cards sit on `canvas` and use `paper`; never `paper-muted`. */
export default function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-xl border border-border bg-paper", className)}
      {...props}
    />
  );
}