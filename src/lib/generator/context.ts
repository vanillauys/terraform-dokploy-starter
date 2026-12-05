import { type Expr, ref, toIdentifier } from "@/lib/hcl";

export interface Variable {
  name: string;
  description: string;
  sensitive: boolean;
  /** Only for a value that goes to a write-only argument or the provider block. Terraform keeps it out of the plan file. */
  ephemeral: boolean;
  example: string;
}

/** Gives unique Terraform names and collects the input variables of one generator run. */
export class Context {
  readonly variables: Variable[] = [];
  readonly #used = new Map<string, Set<string>>();

  /** Returns a name that is unique in its namespace, for example a resource type or `var`. */
  label(namespace: string, text: string, fallback: string): string {
    const used = this.#used.get(namespace) ?? new Set<string>();
    this.#used.set(namespace, used);
    const base = toIdentifier(text, fallback);
    let label = base;
    for (let i = 2; used.has(label); i++) label = `${base}_${i}`;
    used.add(label);
    return label;
  }

  variable(base: string, options: Omit<Variable, "name">): Expr {
    const name = this.label("var", base, "value");
    this.variables.push({ name, ...options });
    return ref(`var.${name}`);
  }

  secret(base: string, description: string): Expr {
    return this.variable(base, { description, sensitive: true, ephemeral: true, example: "" });
  }
}
