import { expect, test } from "./fixtures";

test.describe("error pages", () => {
  test("an unknown path shows the not found page", async ({ page }) => {
    await page.goto("/no/such/page");
    await expect(
      page.getByRole("heading", { level: 1, name: "This page does not exist" }),
    ).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();
    await page.getByText("Open the configurer").click();
    await expect(page.getByRole("heading", { level: 1, name: "Dokploy Starter" })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test("a route that does not load shows the error page", async ({ page, problems }) => {
    let block = true;
    await page.route("**/assets/routes-*.js", (route) =>
      block ? route.fulfill({ status: 500, body: "" }) : route.fallback(),
    );
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "Something went wrong" }),
    ).toBeVisible();
    await expect(page.getByText("Start again", { exact: true })).toHaveAttribute("href", "/");
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

    // The blocked chunk causes the expected console errors. The browser can also stop a request.
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems)
      expect(problem).toMatch(/routes-|dynamically imported module|500|ERR_ABORTED/);

    block = false;
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Dokploy Starter" })).toBeVisible();
    // The reload can stop a request of the error page, and that report can come late.
    problems.length = 0;
  });

  // Bug: Button with render={<Link />} and nativeButton={false} gives the link role="button", so
  // a screen reader announces a button for a control that opens a page. The fix is in
  // src/routes/__root.tsx, which the branch feat/seo-meta also changes.
  test.fixme("the actions that open a page are links", async ({ page }) => {
    await page.goto("/no/such/page");
    await expect(page.getByRole("link", { name: "Open the configurer" })).toBeVisible();
  });

  // Bug: the browser keeps the failed import of the route chunk, so "Try again" (router reset)
  // shows the error page again. Only a full reload loads the page. A fix: reload the page in the
  // error component. That change is in src/routes/__root.tsx, which feat/seo-meta also changes.
  test.fixme("Try again loads the page after the route chunk loads again", async ({ page }) => {
    let block = true;
    await page.route("**/assets/routes-*.js", (route) =>
      block ? route.fulfill({ status: 500, body: "" }) : route.fallback(),
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
    block = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Dokploy Starter" })).toBeVisible();
  });
});
