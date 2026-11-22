import { describe, expect, it } from "vitest";
import {
  READ_STORAGE_KEY,
  countUnread,
  loadReadIds,
  saveReadIds,
} from "./notification-read";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    dump: () => map,
  };
}

describe("notification read state", () => {
  it("round-trips read ids", () => {
    const storage = memoryStorage();
    saveReadIds(new Set(["1", "3"]), storage);
    expect(storage.getItem(READ_STORAGE_KEY)).toContain("1");
    expect([...loadReadIds(storage)].sort()).toEqual(["1", "3"]);
  });

  it("returns an empty set for missing or corrupt data", () => {
    expect(loadReadIds(memoryStorage()).size).toBe(0);
    const storage = memoryStorage();
    storage.setItem(READ_STORAGE_KEY, "not json");
    expect(loadReadIds(storage).size).toBe(0);
    storage.setItem(READ_STORAGE_KEY, JSON.stringify({ a: 1 }));
    expect(loadReadIds(storage).size).toBe(0);
  });

  it("counts unread notifications", () => {
    const items = [{ id: 1 }, { id: 2 }, { id: "3" }];
    expect(countUnread(items, new Set(["1", "3"]))).toBe(1);
    expect(countUnread(items, new Set())).toBe(3);
  });
});
