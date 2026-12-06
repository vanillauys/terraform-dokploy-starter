import { memo } from "react";

import { ElementTile } from "@/components/element-tile";
import { type Config, GitHubSettings, GitLabSettings, Project } from "@/lib/config";

import { ExtraSettings } from "./extra-settings";
import { SwitchField, TextField } from "./fields";
import { FormSection } from "./form-section";
import type { Update } from "./list";
import { FORMAT } from "./messages";

const NAME = Project.shape.name.unwrap().unwrap();
const DESCRIPTION = Project.shape.description.unwrap().unwrap();
const GITHUB_APP = GitHubSettings.shape.providerName.unwrap().unwrap();
const GITLAB_NAME = GitLabSettings.shape.name.unwrap().unwrap();
const GITLAB_URL = GitLabSettings.shape.url.unwrap().unwrap();
const GITLAB_GROUP = GitLabSettings.shape.groupName.unwrap().unwrap();

/** Tells if an application or a compose service of the config uses a Git provider. */
export function uses(config: Config, type: "github" | "gitlab"): boolean {
  return [...config.applications, ...config.composes].some((s) => s.source.type === type);
}

export const ProjectSection = memo(function ProjectSection({
  project,
  githubSettings,
  gitlabSettings,
  github,
  gitlab,
  update,
}: {
  project: Config["project"];
  githubSettings: Config["github"];
  gitlabSettings: Config["gitlab"];
  /** True when the config uses GitHub. */
  github: boolean;
  /** True when the config uses GitLab. */
  gitlab: boolean;
  update: Update;
}) {
  const setProject = (next: Partial<Config["project"]>) =>
    update((c) => ({ ...c, project: { ...c.project, ...next } }));

  return (
    <FormSection
      id="project"
      index={1}
      title="Project"
      summary={
        project.dev
          ? "One project with a production and a dev environment."
          : "One project with a production environment."
      }
    >
      <div className="grid gap-4 rounded-lg border bg-card p-4 shadow-xs sm:grid-cols-2">
        <TextField
          id="project-name"
          label="Project name"
          value={project.name}
          onChange={(name) => setProject({ name })}
          schema={NAME}
          format={FORMAT.name}
          help={["dokploy_project", "name"]}
          description="The README and the zip file use this name too."
        />
        <TextField
          id="project-description"
          label="Description"
          value={project.description}
          onChange={(description) => setProject({ description })}
          schema={DESCRIPTION}
          format={FORMAT.oneLine}
          help={["dokploy_project", "description"]}
        />
        <div className="sm:col-span-2">
          <SwitchField
            id="project-dev"
            label="Add a dev environment"
            checked={project.dev}
            onChange={(dev) => setProject({ dev })}
            description={
              <>
                Dokploy always makes <code>production</code>. This adds <code>dev</code> beside it.
              </>
            }
          />
        </div>
        <ExtraSettings
          id="project-extra"
          owner="preset:project"
          type="dokploy_project"
          preset="project"
          value={project.extra}
          update={(change) =>
            update((c) => ({ ...c, project: { ...c.project, extra: change(c.project.extra) } }))
          }
        />
        {project.dev && (
          <ExtraSettings
            id="project-dev-extra"
            owner="preset:environment"
            type="dokploy_environment"
            preset="environment"
            value={project.devExtra}
            update={(change) =>
              update((c) => ({
                ...c,
                project: { ...c.project, devExtra: change(c.project.devExtra) },
              }))
            }
            label="More dev environment settings"
          />
        )}
      </div>

      {(github || gitlab) && (
        <div className="flex motion-preset-fade flex-col gap-3">
          <h3 className="text-sm font-medium">Git providers</h3>
          {github && (
            <div className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <ElementTile kind="github" size="sm" />
                <p className="text-sm text-muted-foreground">
                  Terraform cannot make a GitHub App. Install one in Dokploy first. The files find
                  it by its name.
                </p>
              </div>
              <TextField
                id="github-provider-name"
                label="GitHub App name in Dokploy"
                value={githubSettings.providerName}
                onChange={(providerName) => update((c) => ({ ...c, github: { providerName } }))}
                schema={GITHUB_APP}
                format={FORMAT.name}
                help={["data.dokploy_github_provider", "name"]}
              />
            </div>
          )}
          {gitlab && (
            <div className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <ElementTile kind="gitlab" size="sm" />
                <p className="text-sm text-muted-foreground">
                  The files make a GitLab provider. Authorize it once in Dokploy after the apply.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="gitlab-name"
                  label="Provider name"
                  value={gitlabSettings.name}
                  onChange={(name) => update((c) => ({ ...c, gitlab: { ...c.gitlab, name } }))}
                  schema={GITLAB_NAME}
                  format={FORMAT.name}
                  help={["dokploy_gitlab_provider", "name"]}
                />
                <TextField
                  id="gitlab-url"
                  label="GitLab URL"
                  value={gitlabSettings.url}
                  placeholder="https://gitlab.com"
                  inputMode="url"
                  onChange={(url) => update((c) => ({ ...c, gitlab: { ...c.gitlab, url } }))}
                  schema={GITLAB_URL}
                  format={FORMAT.url}
                  help={["dokploy_gitlab_provider", "gitlab_url"]}
                  description="Leave it empty for gitlab.com."
                />
                <TextField
                  id="gitlab-group"
                  label="Group name"
                  value={gitlabSettings.groupName}
                  placeholder="Optional"
                  onChange={(groupName) =>
                    update((c) => ({ ...c, gitlab: { ...c.gitlab, groupName } }))
                  }
                  schema={GITLAB_GROUP}
                  format={FORMAT.oneLine}
                  help={["dokploy_gitlab_provider", "group_name"]}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </FormSection>
  );
});
