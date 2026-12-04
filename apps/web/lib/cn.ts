export type ClassValue = string | false | null | undefined;

/** Small class-name joiner — no dependency. */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(" ");
}