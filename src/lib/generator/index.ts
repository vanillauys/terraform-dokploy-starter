import type { Config } from "@/lib/config";
import { attr, block, type BodyItem, bool, object, print, ref, str } from "@/lib/hcl";
import { type GenerateOptions, resourcesFile } from "@/lib/resources/render";

import { Context } from "./context";
import { readme } from "./readme";
import {
  applicationsFile,
  backupsFile,
  composeFile,
  databasesFile,
  notificationsFile,
  projectFile,
} from "./resources";

export interface GeneratedFile {
  path: string;
  content: string;
}

export type { GenerateOptions, Problem, ProblemOwner } from "@/lib/resources/render";

/** Writes the files of a config. Pass the provider schema to write the extra resources and attributes. */
export function generate(config: Config, options: GenerateOptions = {}): GeneratedFile[] {
  const ctx = new Context();
  const endpoint = ctx.variable("dokploy_endpoint", {
    description: "The URL of the Dokploy server, for example https://dokploy.example.com.",
    sensitive: false,
    ephemeral: false,
    example: "https://dokploy.example.com",
  });
  const apiKey = ctx.variable("dokploy_api_key", {
    description: "An API key of the Dokploy server (Settings > Profile > API/CLI).",
    sensitive: true,
    ephemeral: true,
    example: "",
  });

  const [major, minor] = config.version.split(".");
  const versions = [
    block(
      "terraform",
      [],
      [
        attr("required_version", str(">= 1.11")),
        block(
          "required_providers",
          [],
          [
            attr(
              "dokploy",
              object([
                attr("source", str("vanillauys/dokploy")),
                attr("version", str(`~> ${major}.${minor}`)),
              ]),
            ),
          ],
        ),
      ],
    ),
  ];
  const provider = [
    block("provider", ["dokploy"], [attr("endpoint", endpoint), attr("api_key", apiKey)]),
  ];

  const databases = databasesFile(config, ctx);
  const tf: [string, BodyItem[]][] = [
    ["main.tf", projectFile(config, ctx)],
    ["applications.tf", applicationsFile(config, ctx)],
    ["compose.tf", composeFile(config, ctx)],
    ["databases.tf", databases.items],
    ["backups.tf", backupsFile(config, ctx, databases.resources)],
    ["notifications.tf", notificationsFile(config, ctx)],
  ];
  tf.push([
    "resources.tf",
    resourcesFile(
      config,
      ctx,
      tf.flatMap(([, items]) => items),
      options,
    ),
  ]);

  const variables = ctx.variables.map((v) =>
    block(
      "variable",
      [v.name],
      [
        attr("description", str(v.description)),
        attr("type", ref("string")),
        ...(v.sensitive ? [attr("sensitive", bool(true))] : []),
        ...(v.ephemeral ? [attr("ephemeral", bool(true))] : []),
      ],
    ),
  );
  const tfvars = ctx.variables.map((v) => attr(v.name, str(v.example)));

  const files: [string, BodyItem[]][] = [
    ["versions.tf", versions],
    ["provider.tf", provider],
    ["variables.tf", variables],
    ...tf.filter(([, items]) => items.length > 0),
  ];
  return [
    ...files.map(([path, items]) => ({ path, content: print(items) })),
    { path: "terraform.tfvars.example", content: print(tfvars) },
    { path: "README.md", content: readme(config, files, ctx.variables) },
  ];
}
