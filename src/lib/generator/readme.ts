import type { Config } from "@/lib/config";
import type { BodyItem } from "@/lib/hcl";

import type { Variable } from "./context";

function addresses(items: BodyItem[]): string[] {
  return items.flatMap((item) => {
    if (item.kind !== "block") return [];
    const [type, label] = item.labels;
    if (type === undefined || label === undefined) return [];
    if (item.type === "resource") return [`${type}.${label}`];
    if (item.type === "data") return [`data.${type}.${label}`];
    return [];
  });
}

export function readme(
  config: Config,
  files: [string, BodyItem[]][],
  variables: Variable[],
): string {
  const created = files.flatMap(([path, items]) => {
    const list = addresses(items);
    return list.length === 0 ? [] : [`- \`${path}\`:`, ...list.map((a) => `  - \`${a}\``)];
  });
  const secrets = variables
    .filter((v) => v.sensitive)
    .map((v) => `- \`${v.name}\`: ${v.description}`);
  const inputs = variables
    .filter((v) => !v.sensitive)
    .map((v) => `- \`${v.name}\`: ${v.description}`);

  return `# ${config.project.name}

Terraform files for a Dokploy server. The [\`vanillauys/dokploy\`](https://registry.terraform.io/providers/vanillauys/dokploy/latest/docs) provider (version ${config.version}) manages the resources. You need Terraform 1.11 or later.

## What the files create

${created.join("\n")}

## Inputs

${inputs.join("\n")}

## Secrets

These variables are sensitive. The files send each secret to the provider block or to a write-only argument, so Terraform does not keep it in the state. The variables are ephemeral, so Terraform does not keep them in a saved plan either.

${secrets.join("\n")}

To set the values, do one of these steps:

1. Copy \`terraform.tfvars.example\` to \`terraform.tfvars\` and fill in the values. Do not commit \`terraform.tfvars\`: add it to \`.gitignore\`.
2. Export each value as an environment variable, for example \`export TF_VAR_dokploy_api_key=...\`.

To rotate a secret, change the value and increase the matching \`*_wo_version\` argument by one. Terraform sends a write-only value only when its version changes.

## Commands

\`\`\`sh
terraform init
terraform plan
terraform apply
\`\`\`
`;
}
