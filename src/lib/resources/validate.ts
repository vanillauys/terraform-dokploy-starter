import type { Config } from "@/lib/config";
import { generate, type Problem } from "@/lib/generator";
import type { ProviderSchema } from "@/lib/schema";

/**
 * Returns the problems of the extra resources and the extra attributes of a config. It runs the
 * generator, so the problems are the same as the ones of the files that the UI shows.
 */
export function validateConfig(config: Config, schema: ProviderSchema | undefined): Problem[] {
  const problems: Problem[] = [];
  generate(config, { schema, problems });
  return problems;
}
