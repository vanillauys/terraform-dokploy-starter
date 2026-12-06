import { createRootRoute, type ErrorComponentProps, Link, Outlet } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";

export const Route = createRootRoute({
  component: Outlet,
  errorComponent: RootError,
  notFoundComponent: NotFound,
});

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-start gap-4 rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="font-heading text-2xl font-bold tracking-tight font-expanded">{title}</h1>
        {children}
      </div>
    </main>
  );
}

function RootError({ error }: ErrorComponentProps) {
  return (
    <Message title="Something went wrong">
      <p className="text-sm text-muted-foreground">
        The page stopped with an error. Start again with the default config, or try once more.
      </p>
      <pre className="max-w-full overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs">
        {error instanceof Error ? error.message : String(error)}
      </pre>
      <div className="flex gap-2">
        <a href="/" className={buttonVariants()}>
          Start again
        </a>
        {/* The browser keeps a failed import of a route chunk, so only a full reload loads it again. */}
        <Button variant="outline" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    </Message>
  );
}

function NotFound() {
  return (
    <Message title="This page does not exist">
      <title>Page not found · Dokploy Starter</title>
      <meta name="robots" content="noindex" />
      <p className="text-sm text-muted-foreground">The site has one page: the configurer.</p>
      <Link to="/" className={buttonVariants()}>
        Open the configurer
      </Link>
    </Message>
  );
}
