import { afterEach, describe, expect, it, vi } from "vitest";

import {
  clearDueEdit,
  followUrl,
  initialUrlSync,
  readDueEdit,
  saveDueEdit,
  wroteUrl,
} from "@/lib/url-sync";

const decode = (value: string) => ({ from: value });

describe("url sync", () => {
  it("starts with the config of the URL and no due write", () => {
    const state = initialUrlSync("a", decode);
    expect(state).toEqual({ config: { from: "a" }, synced: { from: "a" }, seen: "a", pending: [] });
    expect(state.config).toBe(state.synced);
  });

  it("starts with a due edit and writes it later", () => {
    const state = initialUrlSync("a", decode, "b");
    expect(state.config).toEqual({ from: "b" });
    expect(state.synced).toEqual({ from: "a" });
  });

  it("keeps the same state when the URL did not change", () => {
    const state = initialUrlSync("a", decode);
    expect(followUrl(state, "a", decode)).toBe(state);
  });

  it("keeps an edit when the router gives back a value that the page wrote", () => {
    const start = initialUrlSync("a", decode);
    const edited = { ...start, config: { from: "edit" } };
    const wrote = wroteUrl(edited, edited.config, "b");
    expect(wrote.synced).toBe(edited.config);
    const typedMore = { ...wrote, config: { from: "edit 2" } };
    const next = followUrl(typedMore, "b", decode);
    expect(next.config).toBe(typedMore.config);
    expect(next.seen).toBe("b");
    expect(next.pending).toEqual([]);
  });

  it("skips the values that the router merged", () => {
    let state = initialUrlSync("a", decode);
    state = wroteUrl(state, { from: "b" }, "b");
    state = wroteUrl(state, { from: "c" }, "c");
    const next = followUrl(state, "c", decode);
    expect(next.pending).toEqual([]);
    expect(next.config).toBe(state.config);
  });

  it("takes a value from outside and drops a due write", () => {
    const start = initialUrlSync("a", decode);
    const edited = { ...start, config: { from: "typed" } };
    const next = followUrl(edited, "back", decode);
    expect(next.config).toEqual({ from: "back" });
    expect(next.synced).toBe(next.config);
    expect(next.pending).toEqual([]);
  });
});

function stubStorage() {
  const data = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
  return data;
}

describe("due edit", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives the due edit back for the same URL only", () => {
    stubStorage();
    saveDueEdit("http://x/?c=1.a", "1.b");
    expect(readDueEdit("http://x/?c=1.a")).toBe("1.b");
    expect(readDueEdit("http://x/?c=1.other")).toBeUndefined();
    clearDueEdit();
    expect(readDueEdit("http://x/?c=1.a")).toBeUndefined();
  });

  it("ignores a damaged record", () => {
    const data = stubStorage();
    data.set("dokploy-starter:due-edit", "{not json");
    expect(readDueEdit("http://x/")).toBeUndefined();
    data.set("dokploy-starter:due-edit", JSON.stringify({ href: 1 }));
    expect(readDueEdit("http://x/")).toBeUndefined();
  });
});
