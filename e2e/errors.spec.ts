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

  test("the actions that open a page are links", async ({ page, problems }) => {
    await page.goto("/no/such/page");
    await expect(page.getByRole("link", { name: "Open the configurer" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open the configurer" })).toHaveCount(0);

    await page.route("**/assets/routes-*.js", (route) => route.fulfill({ status: 500, body: "" }));
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Start again" })).toHaveAttribute("href", "/");
    await expect(page.getByRole("button", { name: "Start again" })).toHaveCount(0);
    problems.length = 0;
  });

  test("Try again loads the page after the route chunk loads again", async ({ page, problems }) => {
    let block = true;
    await page.route("**/assets/routes-*.js", (route) =>
      block ? route.fulfill({ status: 500, body: "" }) : route.fallback(),
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
    block = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Dokploy Starter" })).toBeVisible();
    // The blocked chunk and the reload cause the expected console errors.
    problems.length = 0;
  });
});
