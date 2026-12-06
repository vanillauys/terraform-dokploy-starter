import { describe, expect, it } from "vitest";

import { Application, type Config, Database, DEFAULT_CONFIG } from "@/lib/config";

import { DANGLING_INDEX, type ExtraResource, value as v } from "./model";
import { type ListOp, newIndex, referencedKeys, reindexPreset } from "./reindex";

const app = (name: string) => Application.parse({ name });

function config(resources: ExtraResource[]): Config {
  return {
    ...DEFAULT_CONFIG,
    applications: [app("a"), app("b"), app("c")],
    databases: [Database.parse({ name: "db" })],
    resources,
  };
}

const port = (key: string, index: number): ExtraResource => ({
  key,
  type: "dokploy_port",
  name: key,
  attributes: {
    application_id: v.ref({ kind: "application", index }),
    published_port: v.number(1),
  },
});

const indexOf = (c: Config, key: string) => {
  const ref = c.resources.find((r) => r.key === key)?.attributes.application_id;
  return ref?.kind === "ref" && ref.target.kind === "application" ? ref.target.index : undefined;
};

describe("newIndex", () => {
  const cases: [string, number, ListOp, number][] = [
    ["an add keeps each index", 1, { kind: "add" }, 1],
    ["a remove of the item makes it dangling", 1, { kind: "remove", index: 1 }, DANGLING_INDEX],
    ["a remove before the item moves it up", 2, { kind: "remove", index: 0 }, 1],
    ["a remove after the item keeps it", 0, { kind: "remove", index: 2 }, 0],
    ["a duplicate before the item moves it down", 2, { kind: "duplicate", index: 1 }, 3],
    ["a duplicate of the item keeps the original", 1, { kind: "duplicate", index: 1 }, 1],
    ["a move of the item takes the new position", 0, { kind: "move", from: 0, to: 2 }, 2],
    ["a move down past the item moves it up", 1, { kind: "move", from: 0, to: 2 }, 0],
    ["a move up past the item moves it down", 1, { kind: "move", from: 2, to: 0 }, 2],
    ["a move elsewhere keeps the item", 3, { kind: "move", from: 0, to: 1 }, 3],
    [
      "a dangling index stays dangling",
      DANGLING_INDEX,
      { kind: "remove", index: 0 },
      DANGLING_INDEX,
    ],
  ];
  for (const [name, index, op, expected] of cases) {
    it(name, () => expect(newIndex(index, op)).toBe(expected));
  }
});

describe("reindexPreset", () => {
  it("follows a move of the applications", () => {
    const before = config([port("p0", 0), port("p2", 2)]);
    const after = reindexPreset(before, "application", { kind: "move", from: 2, to: 0 });
    expect(indexOf(after, "p0")).toBe(1);
    expect(indexOf(after, "p2")).toBe(0);
  });

  it("makes a reference to a removed application dangling and shifts the others", () => {
    const after = reindexPreset(config([port("p1", 1), port("p2", 2)]), "application", {
      kind: "remove",
      index: 1,
    });
    expect(indexOf(after, "p1")).toBe(DANGLING_INDEX);
    expect(indexOf(after, "p2")).toBe(1);
  });

  it("rewrites references in nested values and in the extra attributes of preset objects", () => {
    const before: Config = {
      ...config([
        {
          key: "perm",
          type: "dokploy_user_permissions",
          name: "perm",
          attributes: {
            accessed_services: v.list(v.ref({ kind: "application", index: 2 })),
            nested: v.objects({ service_id: v.ref({ kind: "application", index: 2 }) }),
          },
        },
      ]),
    };
    const withExtra: Config = {
      ...before,
      databases: [
        {
          ...before.databases[0],
          ...Database.parse({}),
          extra: { x: v.ref({ kind: "application", index: 2 }) },
        },
      ],
    };
    const after = reindexPreset(withExtra, "application", { kind: "remove", index: 0 });
    expect(after.resources[0]?.attributes).toEqual({
      accessed_services: v.list(v.ref({ kind: "application", index: 1 })),
      nested: v.objects({ service_id: v.ref({ kind: "application", index: 1 }) }),
    });
    expect(after.databases[0]?.extra).toEqual({ x: v.ref({ kind: "application", index: 1 }) });
  });

  it("keeps the identity of the parts that do not change", () => {
    const other = port("p", 0);
    const before = config([other]);
    const after = reindexPreset(before, "database", { kind: "remove", index: 0 });
    expect(after).toBe(before);
    const moved = reindexPreset(before, "application", { kind: "move", from: 1, to: 2 });
    expect(moved).toBe(before);
  });

  it("does not touch references of another kind", () => {
    const before = config([
      { ...port("p", 0), attributes: { compose_id: v.ref({ kind: "compose", index: 0 }) } },
    ]);
    expect(reindexPreset(before, "application", { kind: "remove", index: 0 })).toBe(before);
  });
});

describe("referencedKeys", () => {
  it("lists the keys that the references name, also dangling ones", () => {
    const c = config([
      {
        key: "a",
        type: "dokploy_server",
        name: "a",
        attributes: { ssh_key_id: v.resource("gone") },
      },
    ]);
    expect([...referencedKeys(c)]).toEqual(["gone"]);
  });
});
