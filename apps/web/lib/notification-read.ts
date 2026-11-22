/**
 * Client-side read state for notifications.
 *
 * The txserver's notification log has no per-caller read flag yet (handoff §8).
 * Until it does, the web keeps read ids in `localStorage`, keyed per browser.
 * The server remains the source of truth for the events themselves.
 */
export const READ_STORAGE_KEY = "recurrentpay.notifications.read";

/** Fired on `window` after the read set changes, so the bell can refresh. */
export const READ_CHANGED_EVENT = "recurrentpay:notifications-read-changed";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function resolve(storage?: StorageLike): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Load the set of read notification ids. */
export function loadReadIds(storage?: StorageLike): Set<string> {
  const store = resolve(storage);
  if (store === null) return new Set();
  try {
    const raw = store.getItem(READ_STORAGE_KEY);
    if (raw === null) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

/** Persist the set of read notification ids. */
export function saveReadIds(ids: Set<string>, storage?: StorageLike): void {
  const store = resolve(storage);
  if (store === null) return;
  try {
    store.setItem(READ_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // Quota/private mode — read state is best-effort.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(READ_CHANGED_EVENT));
  }
}

/** Count the unread notifications. */
export function countUnread(
  notifications: ReadonlyArray<{ id: number | string }>,
  read: ReadonlySet<string>,
): number {
  return notifications.filter((n) => !read.has(String(n.id))).length;
}
