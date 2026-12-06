import type { Config } from "@/lib/config";
import type { Context } from "@/lib/generator/context";
import {
  attr,
  type Attribute as HclAttribute,
  blank,
  block,
  type Block,
  type BodyItem,
  bool,
  type Expr,
  heredoc,
  list,
  num,
  object,
  type ObjectItem,
  ref,
  str,
  toIdentifier,
} from "@/lib/hcl";
import type { ProviderSchema } from "@/lib/schema";

import {
  type AttrValue,
  type Attributes,
  DANGLING_INDEX,
  type ExtraResource,
  type RefTarget,
  type ResourceMode,
} from "./model";
import {
  PRESET_MANAGED,
  type PresetObject,
  presetObjectExtra,
  presetObjects,
} from "./preset-objects";
import { brokenRules, ENUMS, type Presence, rulesFor } from "./rules";
import { type SchemaAttribute, type SchemaAttributes, schemaAttributes } from "./tree";

/** The part of a config that a problem belongs to. */
export type ProblemOwner =
  | { kind: "config" }
  /** An extra resource, by its key and its index in `config.resources`. */
  | { kind: "resource"; key: string; index: number }
  /** The extra attributes of a preset object. */
  | { kind: "preset"; object: PresetObject };

export interface Problem {
  owner: ProblemOwner;
  /** The attribute path, for example `["swarm", "mode"]`. Empty for the whole block. */
  path: string[];
  message: string;
  /**
   * `error`: the generator left the value out, or `terraform validate` reports the same problem.
   * `warning`: the files are valid, but the result is not what the config asks for.
   */
  severity: "error" | "warning";
}

export interface GenerateOptions {
  /** The provider schema. Without it, the files leave out the extra resources and the extra attributes. */
  schema?: ProviderSchema | undefined;
  /** The generator adds each problem that it finds to this list. */
  problems?: Problem[] | undefined;
  /**
   * The generator writes the address of each block that a reference can point to, keyed by
   * `refTargetKey`, for example `application:0` to `dokploy_application.web`. The production
   * environment maps to `dokploy_project.main`, which holds `production_environment_id`.
   */
  targets?: Map<string, string> | undefined;
}

/** True for the problem of a required attribute that the config does not set yet. */
export function isMissingRequired(problem: Problem): boolean {
  return problem.message.endsWith(". The provider requires it.");
}

const DATABASE_TYPES = new Set([
  "dokploy_postgres",
  "dokploy_mysql",
  "dokploy_mariadb",
  "dokploy_mongo",
  "dokploy_redis",
  "dokploy_libsql",
]);
const PRESET_NOTIFICATION = /^dokploy_(discord|slack|email)_notification$/;

const short = (type: string) => type.replace(/^dokploy_/, "");

function addressOf(b: Block): string {
  const [type = "", label = ""] = b.labels;
  return b.type === "data" ? `data.${type}.${label}` : `${type}.${label}`;
}

/** The blocks that the preset part of the config wrote, in the order of the config lists. */
interface PresetScan {
  addresses: Set<string>;
  applications: Block[];
  composes: Block[];
  databases: Block[];
  notifications: Block[];
  domains: Block[];
  backups: Block[];
  find: (address: string) => Block | undefined;
}

function scan(items: BodyItem[]): PresetScan {
  const blocks = items.filter(
    (i): i is Block => i.kind === "block" && (i.type === "resource" || i.type === "data"),
  );
  const resources = (test: (type: string) => boolean) =>
    blocks.filter((b) => b.type === "resource" && test(b.labels[0] ?? ""));
  return {
    addresses: new Set(blocks.map(addressOf)),
    applications: resources((t) => t === "dokploy_application"),
    composes: resources((t) => t === "dokploy_compose"),
    databases: resources((t) => DATABASE_TYPES.has(t)),
    notifications: resources((t) => PRESET_NOTIFICATION.test(t)),
    domains: resources((t) => t === "dokploy_domain"),
    backups: resources((t) => t === "dokploy_backup"),
    find: (address) => blocks.find((b) => addressOf(b) === address),
  };
}

function domainOf(s: PresetScan, parentAttr: string, parent: Block | undefined): Block | undefined {
  if (parent === undefined) return undefined;
  const path = `${addressOf(parent)}.id`;
  return s.domains.find((d) =>
    d.body.some(
      (i) =>
        i.kind === "attribute" &&
        i.name === parentAttr &&
        i.value.kind === "ref" &&
        i.value.path === path,
    ),
  );
}

const one = (b: Block | undefined): Block[] => (b === undefined ? [] : [b]);

function presetBlocks(s: PresetScan, preset: PresetObject): Block[] {
  switch (preset.kind) {
    case "project":
      return one(s.find("dokploy_project.main"));
    case "environment":
      return one(s.find("dokploy_environment.dev"));
    case "application":
      return one(s.applications[preset.index]);
    case "applicationDomain":
      return one(domainOf(s, "application_id", s.applications[preset.index]));
    case "compose":
      return one(s.composes[preset.index]);
    case "composeDomain":
      return one(domainOf(s, "compose_id", s.composes[preset.index]));
    case "database":
      return one(s.databases[preset.index]);
    case "destination":
      return one(s.find("dokploy_destination.main"));
    case "backup":
      return s.backups;
    case "notification":
      return one(s.notifications[preset.index]);
  }
}

function presetTarget(b: Block | undefined, what: string, index?: number): Target | string {
  if (b === undefined) {
    if (index === DANGLING_INDEX) return `The linked ${what} was removed. Pick another target.`;
    return `The config has no ${what}${index === undefined ? "" : ` ${index + 1}`}.`;
  }
  return {
    address: addressOf(b),
    type: b.labels[0] ?? "",
    mode: b.type === "data" ? "data" : "resource",
  };
}

/** Collects the keys of the extra resources that a value references. */
function referencedKeys(value: AttrValue, out: Set<string>): Set<string> {
  switch (value.kind) {
    case "ref":
      if (value.target.kind === "resource") out.add(value.target.key);
      break;
    case "list":
      for (const item of value.items) referencedKeys(item, out);
      break;
    case "map":
      for (const e of value.entries) referencedKeys(e.value, out);
      break;
    case "object":
      for (const v of Object.values(value.attributes)) referencedKeys(v, out);
      break;
    case "objects":
      for (const item of value.items) for (const v of Object.values(item)) referencedKeys(v, out);
      break;
    default:
      break;
  }
  return out;
}

/** True when a multi-line text keeps its exact value in an indented heredoc. */
function fitsHeredoc(text: string): boolean {
  if (!text.includes("\n") || !text.endsWith("\n") || text.includes("\r")) return false;
  const lines = text.slice(0, -1).split("\n");
  if (lines.some((l) => /[ \t]$/.test(l))) return false;
  return lines.some((l) => l !== "" && !/^[ \t]/.test(l));
}

type Primitive = "string" | "number" | "bool";

function primitiveOf(a: SchemaAttribute | undefined): Primitive | undefined {
  const t = a?.type;
  return t === "string" || t === "number" || t === "bool" ? t : undefined;
}

/** Terraform converts a string to a number or a bool and back, but not a number to a bool. */
function converts(from: Primitive, to: Primitive): boolean {
  return from === to || from === "string" || to === "string";
}

interface Target {
  address: string;
  type: string;
  mode: ResourceMode;
}

interface Extra {
  resource: ExtraResource;
  index: number;
  target: Target | undefined;
}

class Renderer {
  readonly #config: Config;
  readonly #ctx: Context;
  readonly #schema: ProviderSchema;
  readonly #problems: Problem[];
  readonly #scan: PresetScan;
  readonly #targets: Map<string, string> | undefined;
  readonly #extras = new Map<string, Extra>();
  /** For each resource key, the keys that it reaches through references. */
  readonly #reach = new Map<string, Set<string>>();

  constructor(
    config: Config,
    ctx: Context,
    schema: ProviderSchema,
    problems: Problem[],
    presetItems: BodyItem[],
    targets: Map<string, string> | undefined,
  ) {
    this.#targets = targets;
    this.#config = config;
    this.#ctx = ctx;
    this.#schema = schema;
    this.#problems = problems;
    this.#scan = scan(presetItems);
  }

  #problem(
    owner: ProblemOwner,
    path: string[],
    message: string,
    severity: Problem["severity"] = "error",
  ) {
    this.#problems.push({ owner, path, message, severity });
  }

  #attributesOf(type: string, mode: ResourceMode): SchemaAttributes | undefined {
    return schemaAttributes(this.#schema, type, mode);
  }

  /** Gives each extra resource a unique label. A label that a preset block holds is not free. */
  #label(type: string, mode: ResourceMode, name: string): string {
    const namespace = mode === "data" ? `data.${type}` : type;
    for (;;) {
      const label = this.#ctx.label(namespace, name, short(type));
      if (!this.#scan.addresses.has(`${namespace}.${label}`)) return label;
    }
  }

  prepare() {
    this.#config.resources.forEach((resource, index) => {
      const mode = resource.mode ?? "resource";
      let target: Target | undefined;
      if (this.#attributesOf(resource.type, mode) === undefined) {
        const what = mode === "data" ? "data source" : "resource type";
        this.#problem(
          { kind: "resource", key: resource.key, index },
          [],
          `The provider has no ${what} ${resource.type}. The files leave it out.`,
        );
      } else {
        const label = this.#label(resource.type, mode, resource.name);
        const address =
          mode === "data" ? `data.${resource.type}.${label}` : `${resource.type}.${label}`;
        target = { address, type: resource.type, mode };
        this.#targets?.set(`resource:${resource.key}`, address);
      }
      this.#extras.set(resource.key, { resource, index, target });
    });
    const direct = new Map<string, Set<string>>();
    for (const { resource } of this.#extras.values()) {
      const keys = new Set<string>();
      for (const v of Object.values(resource.attributes)) referencedKeys(v, keys);
      direct.set(resource.key, keys);
    }
    for (const key of direct.keys()) {
      const seen = new Set<string>();
      const stack = [...(direct.get(key) ?? [])];
      for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
        if (seen.has(next)) continue;
        seen.add(next);
        stack.push(...(direct.get(next) ?? []));
      }
      this.#reach.set(key, seen);
    }
  }

  extraBlocks(): BodyItem[] {
    const out: BodyItem[] = [];
    for (const { resource, index, target } of this.#extras.values()) {
      if (target === undefined) continue;
      const owner: ProblemOwner = { kind: "resource", key: resource.key, index };
      const attributes = this.#attributesOf(target.type, target.mode) ?? {};
      const label = target.address.split(".").at(-1) ?? "";
      const scope: Scope = { owner, type: target.type, label, self: resource.key };
      const groups = this.#renderAttributes(scope, resource.attributes, attributes, [], new Set());
      const body = joinGroups(groups);
      this.#checkRules(scope, target.type, target.mode, body);
      const [type = "", name = ""] = target.address.replace(/^data\./, "").split(".");
      out.push(block(target.mode === "data" ? "data" : "resource", [type, name], body));
    }
    return out;
  }

  mergePresetExtras() {
    for (const preset of presetObjects(this.#config)) {
      const extra = presetObjectExtra(this.#config, preset);
      if (extra === undefined || Object.keys(extra).length === 0) continue;
      const owner: ProblemOwner = { kind: "preset", object: preset };
      const blocks = presetBlocks(this.#scan, preset);
      if (blocks.length === 0) {
        this.#problem(
          owner,
          [],
          "The preset does not write this block, so the extra attributes have no effect.",
          "warning",
        );
        continue;
      }
      const managed = new Set(PRESET_MANAGED[preset.kind]);
      const kept: Attributes = {};
      for (const [name, v] of Object.entries(extra)) {
        const baseName = name.replace(/_wo(_version)?$/, "");
        if (managed.has(name) || managed.has(baseName)) {
          this.#problem(
            owner,
            [name],
            `The preset form sets ${baseName}. The files keep the preset value.`,
            "warning",
          );
        } else {
          kept[name] = v;
        }
      }
      blocks.forEach((b, position) => {
        const before = this.#problems.length;
        const [type = ""] = b.labels;
        const label = b.labels[1] ?? "";
        const attributes = this.#attributesOf(type, "resource") ?? {};
        const present = new Set(b.body.flatMap((i) => (i.kind === "attribute" ? [i.name] : [])));
        const scope: Scope = { owner, type, label, self: null };
        const groups = this.#renderAttributes(scope, kept, attributes, [], present);
        const items = joinGroups(groups);
        if (items.length > 0) b.body.push(blank(), ...items);
        // A shared object such as `backup` reports each problem once, for its first block.
        if (position === 0) this.#checkRules(scope, type, "resource", b.body);
        else this.#problems.length = before;
      });
    }
  }

  #checkRules(scope: Scope, type: string, mode: ResourceMode, body: (BodyItem | ObjectItem)[]) {
    const attributes = this.#attributesOf(type, mode) ?? {};
    const settable = new Set(
      Object.entries(attributes).flatMap(([name, a]) => (a.required || a.optional ? [name] : [])),
    );
    const rules = rulesFor(type, mode, settable);
    for (const rule of brokenRules(rules, (path) => presence(body, path.split(".")))) {
      this.#problem(scope.owner, [], rule.message);
    }
  }

  /**
   * Renders the attributes of one block or nested object. `present` names the attributes that the
   * block already has, so that the required check counts them. Returns the plain attributes and the
   * write-only secrets as two groups.
   */
  #renderAttributes(
    scope: Scope,
    values: Attributes,
    schema: SchemaAttributes,
    prefix: string[],
    present: ReadonlySet<string>,
  ): [HclAttribute[], HclAttribute[]] {
    const plain: HclAttribute[] = [];
    const secrets: HclAttribute[] = [];
    const names = Object.keys(values).toSorted((a, b) => order(a, b, schema));
    for (const name of names) {
      const v = values[name];
      if (v === undefined) continue;
      const path = [...prefix, name];
      const a = schema[name];
      const companion = /_wo(_version)?$/.test(name) ? name.replace(/_wo(_version)?$/, "") : null;
      if (companion !== null && schema[companion]?.sensitive && a !== undefined) {
        this.#problem(
          scope.owner,
          path,
          `Set ${companion} as a secret. The files write ${name} from it.`,
        );
        continue;
      }
      if (a === undefined) {
        this.#problem(scope.owner, path, `${scope.type} has no attribute ${path.join(".")}.`);
        continue;
      }
      if (!a.required && !a.optional) {
        this.#problem(
          scope.owner,
          path,
          `Terraform sets ${path.join(".")}. A config cannot set it.`,
        );
        continue;
      }
      if (a.deprecated) {
        this.#problem(scope.owner, path, `${path.join(".")} is deprecated.`, "warning");
      }
      const wo = schema[`${name}_wo`];
      if (wo?.writeOnly && a.sensitive) {
        if (v.kind !== "secret") {
          this.#problem(scope.owner, path, `Use a secret for ${path.join(".")}.`);
          continue;
        }
        const variable = this.#ctx.secret(
          variableName(scope, path),
          `The ${path.join(".")} of ${scope.type}.${scope.label}.`,
        );
        secrets.push(attr(`${name}_wo`, variable));
        if (schema[`${name}_wo_version`] !== undefined) {
          secrets.push(attr(`${name}_wo_version`, num(1)));
        }
        continue;
      }
      const expr = this.#renderValue(scope, v, a, path);
      if (expr !== null) plain.push(attr(name, expr));
    }
    const written = new Set([
      ...present,
      ...plain.map((p) => p.name),
      ...secrets.map((p) => p.name),
    ]);
    for (const [name, a] of Object.entries(schema)) {
      const wo = schema[`${name}_wo`];
      const needsSecret = wo?.writeOnly === true && wo.description.includes("Set exactly one of");
      if (!(a.required || needsSecret)) continue;
      if (written.has(name) || written.has(`${name}_wo`)) continue;
      const path = [...prefix, name];
      this.#problem(scope.owner, path, `Set ${path.join(".")}. The provider requires it.`);
    }
    return [plain, secrets];
  }

  #renderValue(scope: Scope, v: AttrValue, a: SchemaAttribute, path: string[]): Expr | null {
    const dotted = path.join(".");
    const nested = a.nested;
    if (nested) {
      const attributes = nested.attributes;
      if (nested.mode === "single") {
        if (v.kind !== "object") return this.#wrongKind(scope, path, "an object");
        const [plain, secrets] = this.#renderAttributes(
          scope,
          v.attributes,
          attributes,
          path,
          new Set(),
        );
        return object([...plain, ...secrets]);
      }
      if (nested.mode === "list" || nested.mode === "set") {
        if (v.kind !== "objects") return this.#wrongKind(scope, path, "a list of objects");
        const { minItems: min, maxItems: max } = nested;
        if (
          (min !== undefined && v.items.length < min) ||
          (max !== undefined && v.items.length > max)
        ) {
          this.#problem(
            scope.owner,
            path,
            `Use ${min ?? 0} to ${max ?? "any number of"} items in ${dotted}.`,
          );
        }
        return list(
          v.items.map((item, i) => {
            const [plain, secrets] = this.#renderAttributes(
              scope,
              item,
              attributes,
              [...path, String(i)],
              new Set(),
            );
            return object([...plain, ...secrets]);
          }),
        );
      }
      this.#problem(scope.owner, path, `The files cannot write ${dotted}.`);
      return null;
    }
    const t = a.type;
    const p = primitiveOf(a);
    if (p !== undefined) return this.#renderPrimitive(scope, v, p, a.sensitive, path);
    if (Array.isArray(t) && (t[0] === "list" || t[0] === "set" || t[0] === "map")) {
      const element = t[1];
      if (element !== "string" && element !== "number" && element !== "bool") {
        this.#problem(scope.owner, path, `The files cannot write ${dotted}.`);
        return null;
      }
      if (v.kind === "expr") return this.#renderExpr(scope, v.value, path);
      if (t[0] === "map") {
        if (v.kind !== "map") return this.#wrongKind(scope, path, "a map");
        const seen = new Set<string>();
        const items: HclAttribute[] = [];
        for (const e of v.entries) {
          if (seen.has(e.key)) {
            this.#problem(scope.owner, [...path, e.key], `${dotted} has the key "${e.key}" twice.`);
            continue;
          }
          seen.add(e.key);
          const expr = this.#renderPrimitive(scope, e.value, element, false, [...path, e.key]);
          if (expr !== null) items.push(attr(e.key, expr));
        }
        return object(items);
      }
      if (v.kind !== "list") return this.#wrongKind(scope, path, "a list");
      const items = v.items.flatMap((item, i) => {
        const expr = this.#renderPrimitive(scope, item, element, false, [...path, String(i)]);
        return expr === null ? [] : [expr];
      });
      return list(items);
    }
    this.#problem(scope.owner, path, `The files cannot write ${dotted}.`);
    return null;
  }

  #wrongKind(scope: Scope, path: string[], expected: string): null {
    this.#problem(scope.owner, path, `${path.join(".")} needs ${expected}.`);
    return null;
  }

  /** Renders one string, number, or bool. A sensitive attribute takes only a secret or a reference. */
  #renderPrimitive(
    scope: Scope,
    v: AttrValue,
    kind: Primitive,
    sensitive: boolean,
    path: string[],
  ): Expr | null {
    const dotted = path.join(".");
    const literal = v.kind === "string" || v.kind === "number" || v.kind === "bool";
    if (sensitive && (literal || v.kind === "variable")) {
      this.#problem(scope.owner, path, `Use a secret for ${dotted}.`);
      return null;
    }
    switch (v.kind) {
      case "string": {
        if (kind !== "string") return this.#wrongKind(scope, path, `a ${kind}`);
        const allowed = ENUMS[`${scope.type}.${path.filter((s) => !/^\d+$/.test(s)).join(".")}`];
        if (allowed !== undefined && !allowed.includes(v.value)) {
          this.#problem(scope.owner, path, `Use one of: ${allowed.join(", ")}.`);
        }
        return fitsHeredoc(v.value) ? heredoc(v.value) : str(v.value);
      }
      case "number":
        return kind === "number" ? num(v.value) : this.#wrongKind(scope, path, `a ${kind}`);
      case "bool":
        return kind === "bool" ? bool(v.value) : this.#wrongKind(scope, path, `a ${kind}`);
      case "secret":
        // A secret also fits a plain attribute or a map value. Terraform then treats it as sensitive.
        return this.#ctx.variable(variableName(scope, path), {
          description: `The ${dotted} of ${scope.type}.${scope.label}. Terraform keeps it in the state, because the attribute has no write-only form.`,
          sensitive: true,
          ephemeral: false,
          example: "",
        });
      case "variable":
        return this.#ctx.variable(variableName(scope, path), {
          description: v.description ?? `The ${dotted} of ${scope.type}.${scope.label}.`,
          sensitive: false,
          ephemeral: false,
          example: v.example ?? "",
        });
      case "ref":
        return this.#renderRef(scope, v.target, v.attribute, kind, path);
      case "expr":
        return this.#renderExpr(scope, v.value, path);
      default:
        return this.#wrongKind(scope, path, `a ${kind}`);
    }
  }

  #resolveTarget(target: RefTarget, attribute: string): Target | string {
    const s = this.#scan;
    switch (target.kind) {
      case "resource": {
        const extra = this.#extras.get(target.key);
        if (extra === undefined) return `No extra resource has the key ${target.key}.`;
        if (extra.target === undefined) return `The resource ${target.key} has an unknown type.`;
        return extra.target;
      }
      case "project":
        return presetTarget(s.find("dokploy_project.main"), "project");
      case "environment":
        if (target.environment === "production") {
          if (attribute !== "id") return "Only the id of the production environment is known.";
          return { address: "dokploy_project.main", type: "dokploy_project", mode: "resource" };
        }
        return presetTarget(s.find("dokploy_environment.dev"), "dev environment");
      case "application":
        return presetTarget(s.applications[target.index], "application", target.index);
      case "compose":
        return presetTarget(s.composes[target.index], "compose service", target.index);
      case "database":
        return presetTarget(s.databases[target.index], "database", target.index);
      case "destination":
        return presetTarget(s.find("dokploy_destination.main"), "backup destination");
      case "notification":
        return presetTarget(s.notifications[target.index], "notification", target.index);
      case "github":
        return presetTarget(s.find("data.dokploy_github_provider.main"), "GitHub provider");
      case "gitlab":
        return presetTarget(s.find("dokploy_gitlab_provider.main"), "GitLab provider");
    }
  }

  #renderRef(
    scope: Scope,
    target: RefTarget,
    attribute: string,
    kind: Primitive,
    path: string[],
  ): Expr | null {
    if (target.kind === "resource" && scope.self !== null) {
      const back = this.#reach.get(target.key);
      if (target.key === scope.self || back?.has(scope.self)) {
        this.#problem(
          scope.owner,
          path,
          "The reference makes a cycle. Terraform cannot order the blocks.",
        );
        return null;
      }
    }
    const resolved = this.#resolveTarget(target, attribute);
    if (typeof resolved === "string") {
      this.#problem(scope.owner, path, resolved);
      return null;
    }
    const isProduction = target.kind === "environment" && target.environment === "production";
    const name = isProduction ? "production_environment_id" : attribute;
    const found = primitiveOf(this.#attributesOf(resolved.type, resolved.mode)?.[name]);
    if (found === undefined) {
      this.#problem(
        scope.owner,
        path,
        `${resolved.address} has no attribute ${name} that fits here.`,
      );
      return null;
    }
    if (!converts(found, kind)) {
      this.#problem(scope.owner, path, `${resolved.address}.${name} is a ${found}, not a ${kind}.`);
      return null;
    }
    return ref(`${resolved.address}.${name}`);
  }

  #renderExpr(scope: Scope, text: string, path: string[]): Expr | null {
    const parts = text.split(".");
    const root =
      parts[0] === "var"
        ? parts.slice(0, 2)
        : parts[0] === "data"
          ? parts.slice(0, 3)
          : parts.slice(0, 2);
    const address = root.join(".");
    const declared =
      parts[0] === "var"
        ? this.#ctx.variables.some((v) => v.name === parts[1])
        : this.#scan.addresses.has(address) ||
          [...this.#extras.values()].some((e) => e.target?.address === address);
    if (!declared) {
      this.#problem(scope.owner, path, `${address} is not declared in the files.`);
      return null;
    }
    return ref(text);
  }
}

interface Scope {
  owner: ProblemOwner;
  type: string;
  label: string;
  /** The key of the extra resource, or null for a preset block. */
  self: string | null;
}

function variableName(scope: Scope, path: string[]): string {
  return toIdentifier(`${short(scope.type)}_${scope.label}_${path.join("_")}`, "value");
}

/** Sorts attribute names: `name` first, then the required ones, then the others. */
function order(a: string, b: string, schema: SchemaAttributes): number {
  const rank = (n: string) => (n === "name" ? 0 : schema[n]?.required ? 1 : 2);
  return rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0);
}

function joinGroups([plain, secrets]: [HclAttribute[], HclAttribute[]]): BodyItem[] {
  if (plain.length === 0) return secrets;
  if (secrets.length === 0) return plain;
  return [...plain, blank(), ...secrets];
}

/** Reads one attribute path of a block body for a rule check. A secret counts through `<name>_wo`. */
function presence(items: readonly (BodyItem | ObjectItem)[], path: string[]): Presence {
  const [head, ...rest] = path;
  const found = items.find(
    (i): i is HclAttribute =>
      i.kind === "attribute" && (i.name === head || i.name === `${head}_wo`),
  );
  if (found === undefined) return { set: false };
  if (rest.length === 0) {
    return found.value.kind === "string" ? { set: true, text: found.value.value } : { set: true };
  }
  return found.value.kind === "object" ? presence(found.value.body, rest) : { set: false };
}

/** True when the config holds an extra resource or an extra attribute. They need the schema. */
export function hasExtras(config: Config): boolean {
  return (
    config.resources.length > 0 ||
    presetObjects(config).some((o) => Object.keys(presetObjectExtra(config, o) ?? {}).length > 0)
  );
}

/** Writes the address of each preset block that a reference can point to. */
function presetAddresses(s: PresetScan, out: Map<string, string>) {
  const put = (key: string, b: Block | undefined) => {
    if (b !== undefined) out.set(key, addressOf(b));
  };
  const project = s.find("dokploy_project.main");
  put("project", project);
  put("environment:production", project);
  put("environment:dev", s.find("dokploy_environment.dev"));
  put("destination", s.find("dokploy_destination.main"));
  put("github", s.find("data.dokploy_github_provider.main"));
  put("gitlab", s.find("dokploy_gitlab_provider.main"));
  s.applications.forEach((b, i) => put(`application:${i}`, b));
  s.composes.forEach((b, i) => put(`compose:${i}`, b));
  s.databases.forEach((b, i) => put(`database:${i}`, b));
  s.notifications.forEach((b, i) => put(`notification:${i}`, b));
}

/**
 * Writes the extra resources of a config, and merges the extra attributes of the preset objects into
 * the preset blocks. `presetItems` holds the blocks of the preset files; the function changes them in
 * place. Without a schema, the function writes nothing and reports one problem.
 */
export function resourcesFile(
  config: Config,
  ctx: Context,
  presetItems: BodyItem[],
  options: GenerateOptions,
): BodyItem[] {
  const problems = options.problems ?? [];
  if (options.targets !== undefined) presetAddresses(scan(presetItems), options.targets);
  const extras = hasExtras(config);
  if (options.schema === undefined) {
    if (extras) {
      problems.push({
        owner: { kind: "config" },
        path: [],
        message:
          "The provider schema is not loaded. The files leave out the extra resources and attributes.",
        severity: "warning",
      });
    }
    return [];
  }
  if (!extras) return [];
  const renderer = new Renderer(
    config,
    ctx,
    options.schema,
    problems,
    presetItems,
    options.targets,
  );
  renderer.prepare();
  renderer.mergePresetExtras();
  return renderer.extraBlocks();
}
