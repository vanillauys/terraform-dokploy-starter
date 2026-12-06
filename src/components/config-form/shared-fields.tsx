import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  ComposeDomain,
  Domain,
  type EnvironmentName,
  EnvVar,
  GitHubSource,
  GitLabSource,
} from "@/lib/config";
import type { Attributes } from "@/lib/resources/model";

import { ExtraSettings } from "./extra-settings";
import { ChoiceField, NumberField, SwitchField, TextField } from "./fields";
import { focusLater } from "./form-section";
import { FORMAT } from "./messages";

const OWNER = GitHubSource.shape.owner.unwrap().unwrap();
const REPOSITORY = GitHubSource.shape.repository.unwrap().unwrap();
const BRANCH = GitHubSource.shape.branch.unwrap().unwrap();
const PROJECT_ID = GitLabSource.shape.projectId.unwrap().unwrap();
const PATH_NAMESPACE = GitLabSource.shape.pathNamespace.unwrap().unwrap();
const HOST = Domain.shape.host.unwrap().unwrap();
const PORT = Domain.shape.port.unwrap().unwrap();
const SERVICE_NAME = ComposeDomain.shape.serviceName.unwrap().unwrap();
const ENV_KEY = EnvVar.shape.key.unwrap();
const ENV_VALUE = EnvVar.shape.value.unwrap();

export const GIT_DEFAULTS = { owner: "my-org", repository: "my-app", branch: "main" };

/** Turns a display name into a DNS label for a sample host name. */
export function toLabel(name: string): string {
  const label = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return label === "" ? "app" : label.slice(0, 63);
}

type GitSource = ReturnType<typeof GitHubSource.parse> | ReturnType<typeof GitLabSource.parse>;

export function EnvironmentField({
  id,
  value,
  devExists,
  onChange,
  resource,
}: {
  id: string;
  value: EnvironmentName;
  devExists: boolean;
  onChange: (value: EnvironmentName) => void;
  resource: string;
}) {
  return (
    <ChoiceField
      id={id}
      label="Environment"
      value={value}
      onChange={onChange}
      options={[
        { value: "production", label: "production" },
        { value: "dev", label: "dev" },
      ]}
      help={[resource, "environment_id"]}
      description={
        value === "dev" && !devExists
          ? "The project has no dev environment, so the files use production."
          : undefined
      }
    />
  );
}

export function GitFields<S extends GitSource>({
  id,
  source,
  onChange,
  resource,
}: {
  id: string;
  source: S;
  onChange: (source: S) => void;
  resource: string;
}) {
  const kind = source.type;
  return (
    <>
      <TextField
        id={`${id}-owner`}
        label={kind === "github" ? "Owner" : "Owner or group"}
        value={source.owner}
        onChange={(owner) => onChange({ ...source, owner })}
        schema={OWNER}
        format={FORMAT.slug}
        help={[resource, `${kind}.owner`]}
      />
      <TextField
        id={`${id}-repository`}
        label="Repository"
        value={source.repository}
        onChange={(repository) => onChange({ ...source, repository })}
        schema={REPOSITORY}
        format={FORMAT.slug}
        help={[resource, `${kind}.repository`]}
      />
      <TextField
        id={`${id}-branch`}
        label="Branch"
        value={source.branch}
        onChange={(branch) => onChange({ ...source, branch })}
        schema={BRANCH}
        format={FORMAT.oneLine}
        help={[resource, `${kind}.branch`]}
      />
      {source.type === "gitlab" && (
        <>
          <NumberField
            id={`${id}-project-id`}
            label="GitLab project ID"
            value={source.projectId}
            onChange={(projectId) => onChange({ ...source, projectId })}
            schema={PROJECT_ID}
            help={[resource, "gitlab.project_id"]}
          />
          <TextField
            id={`${id}-path-namespace`}
            label="Path with namespace"
            value={source.pathNamespace}
            onChange={(pathNamespace) => onChange({ ...source, pathNamespace })}
            schema={PATH_NAMESPACE}
            format={FORMAT.oneLine}
            help={[resource, "gitlab.path_namespace"]}
          />
        </>
      )}
    </>
  );
}

interface DomainValue {
  host: string;
  port: number;
  https: boolean;
  extra?: Attributes | undefined;
}

export function DomainFields<D extends DomainValue>({
  id,
  domain,
  fallback,
  onChange,
  serviceName,
  extra,
}: {
  id: string;
  domain: D | null;
  fallback: D;
  onChange: (domain: D | null) => void;
  /** The owner of the problems of the domain block, for its "More settings". */
  extra: { owner: string; preset: "applicationDomain" | "composeDomain" };
  /** Only for a compose service: the name of the service in the compose file. */
  serviceName?: { value: string; onChange: (value: string) => void } | undefined;
}) {
  return (
    <>
      <div className="sm:col-span-2">
        <SwitchField
          id={`${id}-domain`}
          label="Serve it on a domain"
          checked={domain !== null}
          onChange={(on) => onChange(on ? fallback : null)}
          description="Adds a dokploy_domain. Traefik routes the host to the container."
        />
      </div>
      {domain !== null && (
        <>
          <TextField
            id={`${id}-host`}
            label="Host"
            value={domain.host}
            onChange={(host) => onChange({ ...domain, host })}
            schema={HOST}
            format={FORMAT.host}
            help={["dokploy_domain", "host"]}
          />
          <NumberField
            id={`${id}-port`}
            label="Container port"
            value={domain.port}
            onChange={(port) => onChange({ ...domain, port })}
            schema={PORT}
            help={["dokploy_domain", "port"]}
          />
          {serviceName && (
            <TextField
              id={`${id}-service-name`}
              label="Compose service"
              value={serviceName.value}
              onChange={serviceName.onChange}
              schema={SERVICE_NAME}
              format={FORMAT.slug}
              help={["dokploy_domain", "service_name"]}
            />
          )}
          <div className="self-end pb-1">
            <SwitchField
              id={`${id}-https`}
              label="HTTPS with Let's Encrypt"
              checked={domain.https}
              onChange={(https) => onChange({ ...domain, https })}
              help={["dokploy_domain", "https"]}
            />
          </div>
          <ExtraSettings
            id={`${id}-domain-extra`}
            owner={extra.owner}
            type="dokploy_domain"
            preset={extra.preset}
            value={domain.extra}
            update={(change) => onChange({ ...domain, extra: change(domain.extra) })}
            label="More domain settings"
          />
        </>
      )}
    </>
  );
}

export function EnvVarsField({
  id,
  vars,
  onChange,
}: {
  id: string;
  vars: EnvVar[];
  onChange: (vars: EnvVar[]) => void;
}) {
  const set = (i: number, v: EnvVar) => onChange(vars.map((old, j) => (j === i ? v : old)));
  return (
    <fieldset className="flex flex-col gap-3 sm:col-span-2" data-testid={`${id}-env`}>
      <legend className="mb-2 text-sm font-medium">Environment variables</legend>
      {vars.length === 0 && (
        <p className="text-sm text-muted-foreground">
          None yet. The files write them to the <code>env</code> argument as <code>KEY=value</code>{" "}
          lines.
        </p>
      )}
      {vars.map((v, i) => (
        <div
          // oxlint-disable-next-line react/no-array-index-key -- A variable has no id. The position is the identity.
          key={i}
          className="grid grid-cols-2 items-start gap-2"
        >
          <TextField
            id={`${id}-env-${i}-key`}
            label={`Key ${i + 1}`}
            value={v.key}
            onChange={(key) => set(i, { ...v, key })}
            schema={ENV_KEY}
            format={FORMAT.envKey}
          />
          <div className="flex items-end gap-1">
            <div className="min-w-0 flex-1">
              <TextField
                id={`${id}-env-${i}-value`}
                label={`Value ${i + 1}`}
                value={v.value}
                onChange={(value) => set(i, { ...v, value })}
                schema={ENV_VALUE}
                format={FORMAT.oneLine}
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove variable ${v.key}`}
              onClick={() => {
                onChange(vars.filter((_, j) => j !== i));
                focusLater(`${id}-env-add`);
              }}
              data-testid={`${id}-env-${i}-remove`}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
        </div>
      ))}
      <div>
        <Button
          id={`${id}-env-add`}
          variant="outline"
          size="sm"
          disabled={vars.length >= 50}
          onClick={() => {
            onChange([...vars, { key: "KEY", value: "" }]);
            focusLater(`${id}-env-${vars.length}-key`);
          }}
          data-testid={`${id}-env-add`}
        >
          <Plus aria-hidden="true" data-icon="inline-start" />
          Add a variable
        </Button>
      </div>
    </fieldset>
  );
}
