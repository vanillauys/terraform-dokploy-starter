import { ArrowUpRight, FileLock2, KeyRound, MonitorSmartphone, Terminal } from "lucide-react";

const STEPS = [
  {
    title: "Build the parts",
    text: "Start from a preset or from a project. Then open each part (services, databases, backups, notifications, resources) and add what your server runs.",
  },
  {
    title: "Check the files",
    text: "The live preview shows the file of the open part and marks each line that changes while you type. The address bar holds the full config, so you can share the link.",
  },
  {
    title: "Apply the files",
    text: "Download the .zip file. Copy terraform.tfvars.example to terraform.tfvars and add your values. Then run terraform init, plan, and apply.",
  },
];

const FILES = [
  { path: "versions.tf", text: "Terraform 1.11 or later and the provider version." },
  { path: "provider.tf", text: "The endpoint and the API key of your Dokploy server." },
  {
    path: "variables.tf",
    text: "Each input. Each secret is sensitive, and ephemeral when its argument is write-only.",
  },
  {
    path: "project.tf",
    text: "The project, its dev environment, and the Git providers that the services use.",
  },
  {
    path: "services.tf, databases.tf, backups.tf, notifications.tf, resources.tf",
    text: "One file for each part of the build. A file is there only when the config has that part.",
  },
  { path: "terraform.tfvars.example", text: "A template for the variable values." },
  { path: "README.md", text: "What the files create, the secrets, and the commands." },
];

const SECURITY = [
  {
    icon: MonitorSmartphone,
    text: "All generation runs in your browser. No data leaves the page, and the page sends no request to another site.",
  },
  {
    icon: KeyRound,
    text: "The form never asks for a secret. Each secret becomes a sensitive variable.",
  },
  {
    icon: FileLock2,
    text: "A secret with a write-only argument stays out of the state. The README lists each secret that the state keeps.",
  },
  {
    icon: Terminal,
    text: "Write-only arguments need Terraform 1.11 or later.",
  },
];

/** The same questions and answers are in the FAQPage JSON-LD in index.html. Change both. */
const FAQ = [
  {
    q: "Does the site send my config to a server?",
    a: "No. The site is static files, and all generation runs in your browser. The share link holds the config in the URL. Give the link only to people that can see the config.",
  },
  {
    q: "Where do the secrets go?",
    a: "The form never asks for a secret. Each password, token, and API key becomes a sensitive Terraform variable. When the argument has a write-only form, the variable is also ephemeral, and Terraform does not keep the value in the state or in a saved plan. Each secret of the preset parts has a write-only form. Some extra resources have a secret with no write-only form. Terraform keeps those values in the state, and the README lists them.",
  },
  {
    q: "Which Terraform version do I need?",
    a: "Terraform 1.11 or later. Ephemeral variables and write-only arguments need version 1.11. The files pin the provider version that you select at the top of the page.",
  },
  {
    q: "Can the files create the GitHub App?",
    a: "No. Terraform cannot create a GitHub App. Connect the GitHub App in Dokploy first. The files find it by its name with a data source. For GitLab, the files create the provider connection.",
  },
  {
    q: "Can I add a resource that the parts do not cover?",
    a: "Yes. The Resources part adds any of the 51 resource types and 47 data sources of the provider, with a form from the provider schema. A value can be a literal, a reference to another block, a variable, or a secret. Each preset item also has More settings for the arguments that its form does not show.",
  },
  {
    q: "Is this an official Dokploy tool?",
    a: "No. Dokploy Starter is an unofficial, open-source tool under the MIT license. It is not affiliated with Dokploy or HashiCorp.",
  },
];

const LINKS = [
  { href: "https://github.com/vanillauys/terraform-dokploy-starter", label: "Source code" },
  { href: "https://github.com/vanillauys/terraform-provider-dokploy", label: "Provider" },
  { href: "https://registry.terraform.io/providers/vanillauys/dokploy/latest/docs", label: "Docs" },
];

function Heading({ id, title, summary }: { id: string; title: string; summary: string }) {
  return (
    <header className="flex flex-col gap-0.5 border-b pb-3">
      <h2 id={id} className="font-heading text-lg font-semibold tracking-tight font-semi-expanded">
        {title}
      </h2>
      <p className="text-sm text-muted-foreground">{summary}</p>
    </header>
  );
}

/** The guide below the configurer: the steps, the files, the security facts, and the questions. */
export function AboutSection() {
  return (
    <>
      <section
        aria-labelledby="about-steps"
        className="border-t bg-background/85"
        data-testid="about"
      >
        <div className="mx-auto flex max-w-screen-2xl flex-col gap-14 px-4 py-14 sm:px-6">
          <div className="flex flex-col gap-5">
            <Heading
              id="about-steps"
              title="How it works"
              summary="From a project to a Dokploy server in three steps."
            />
            <ol className="grid gap-4 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li
                  key={step.title}
                  className="flex flex-col gap-3 rounded-lg border bg-card p-5 shadow-xs"
                >
                  <span
                    aria-hidden="true"
                    className="font-heading text-3xl leading-none font-bold text-primary font-expanded tabular-nums"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-medium">{step.title}</h3>
                    <p className="max-w-prose text-sm text-muted-foreground">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="grid gap-14 lg:grid-cols-2 lg:gap-8">
            <section aria-labelledby="about-files" className="flex flex-col gap-5">
              <Heading
                id="about-files"
                title="What the files hold"
                summary="Plain Terraform files that you keep in your own repository."
              />
              <dl className="flex flex-col divide-y rounded-lg border bg-card shadow-xs">
                {FILES.map((file) => (
                  <div key={file.path} className="flex flex-col gap-1 px-4 py-3">
                    <dt className="font-mono text-xs">{file.path}</dt>
                    <dd className="text-sm text-muted-foreground">{file.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section aria-labelledby="about-security" className="flex flex-col gap-5">
              <Heading
                id="about-security"
                title="Security"
                summary="The config stays on your computer, and the secrets stay out of the state."
              />
              <ul className="flex flex-col gap-4 rounded-lg border bg-card p-5 shadow-xs">
                {SECURITY.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <p className="max-w-prose pt-1.5 text-sm">{text}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section aria-labelledby="about-faq" className="flex flex-col gap-5">
            <Heading
              id="about-faq"
              title="Questions"
              summary="Short answers about the data, the secrets, and the versions."
            />
            <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
              {FAQ.map((item) => (
                <div key={item.q} className="flex flex-col gap-1">
                  <h3 className="font-medium">{item.q}</h3>
                  <p className="max-w-prose text-sm text-muted-foreground">{item.a}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </section>
      <footer className="border-t bg-background/85">
        <div className="mx-auto flex max-w-screen-2xl flex-col gap-3 px-4 pt-6 pb-44 text-sm text-muted-foreground sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:pb-6">
          <p className="max-w-prose">
            An unofficial tool by Wihan Uys under the MIT license. It is not affiliated with Dokploy
            or HashiCorp.
          </p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 underline-offset-4 hover:text-foreground hover:underline"
                >
                  {link.label}
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
            <li>
              <a
                href="/llms.txt"
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                llms.txt
              </a>
            </li>
          </ul>
        </div>
      </footer>
    </>
  );
}
