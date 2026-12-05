import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { Button } from "@/components/ui/button";

const searchSchema = z.object({
  project: z.string().min(1).default("my-project").catch("my-project"),
});

export const Route = createFileRoute("/")({
  validateSearch: searchSchema,
  component: HomePage,
});

function HomePage() {
  const { project } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <main className="flex min-h-svh flex-col items-start gap-4 p-6">
      <h1 className="motion-preset-fade text-2xl font-medium">terraform-dokploy-starter</h1>
      <p className="text-muted-foreground">
        Project: <code>{project}</code>
      </p>
      <Button onClick={() => navigate({ search: { project: `${project}-copy` } })}>
        Change the project name
      </Button>
    </main>
  );
}
