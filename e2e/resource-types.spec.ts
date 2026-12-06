import type { Page } from "@playwright/test";

import { exampleConfig, RESOURCE_EXAMPLES } from "@/lib/resources/fixtures";
import { type AttrValue, type Attributes, refTargetKey } from "@/lib/resources/model";

import { expect, open, openPart, test } from "./fixtures";

/** A field that the card must show, and the value that the field must hold. */
interface Expected {
  id: string;
  value: string | undefined;
}

/** Lists each field id of an example and the text that the field must show. */
function expectedFields(prefix: string, attributes: Attributes): Expected[] {
  return Object.entries(attributes).flatMap(([name, value]) =>
    fieldsOf(`${prefix}-${name}`, value),
  );
}

function fieldsOf(id: string, value: AttrValue): Expected[] {
  switch (value.kind) {
    case "string":
    case "expr":
      return [{ id, value: value.value }];
    case "number":
      return [{ id, value: String(value.value) }];
    case "bool":
      return [{ id, value: String(value.value) }];
    case "ref":
      return [{ id, value: refTargetKey(value.target) }];
    case "secret":
      return [{ id, value: undefined }];
    case "variable":
      return [{ id: `${id}-description`, value: value.description ?? "" }];
    case "list":
      return value.items.flatMap((item, i) => fieldsOf(`${id}-${i}`, item));
    case "map":
      return value.entries.flatMap((e, i) => [
        { id: `${id}-${i}-key`, value: e.key },
        ...fieldsOf(`${id}-${i}-value`, e.value),
      ]);
    case "object":
      return expectedFields(id, value.attributes);
    case "objects":
      return value.items.flatMap((item, i) => expectedFields(`${id}-${i}`, item));
  }
}

/** Reads what a field shows: the value of an input, the target of a reference, or the choice. */
function readField(page: Page, id: string): Promise<string | null> {
  return page.evaluate((target) => {
    const el = document.getElementById(target);
    if (el === null) return null;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value;
    return el.dataset.target ?? el.dataset.value ?? el.textContent ?? "";
  }, id);
}

test.describe("each resource type from its example link", () => {
  test.describe.configure({ mode: "parallel" });

  for (const example of RESOURCE_EXAMPLES) {
    test(`${example.type} shows each example attribute and no error`, async ({ page }) => {
      const config = exampleConfig(example.type);
      if (config === undefined) throw new Error(`No example config for ${example.type}`);
      const index = config.resources.findIndex((r) => r.key === example.key);
      expect(index).toBeGreaterThanOrEqual(0);

      await open(page, config);
      await openPart(page, "resources");
      const card = page.getByTestId(`resources-${index}`);
      const toggle = page.locator(`#resources-${index}-toggle`);
      if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
      await expect(page.locator(`#resources-${index}-name`)).toHaveValue(example.name);
      await expect(card.getByTestId("form-skeleton")).toHaveCount(0);

      for (const field of expectedFields(`resources-${index}-attr`, example.attributes)) {
        await expect.poll(() => readField(page, field.id), field.id).not.toBeNull();
        if (field.value === undefined) continue;
        const shown = await readField(page, field.id);
        if (field.id.endsWith("-description") || shown === field.value) continue;
        // An enum shows its value in a select trigger, with the label text around it.
        expect(shown ?? "", field.id).toContain(field.value);
      }
      await expect(card.locator("[data-testid$='-error']")).toHaveCount(0);
      await expect(card.getByTestId(`resources-${index}-problems-mark`)).toHaveCount(0);
      await expect(card.getByTestId(`resources-${index}-attr-problems`)).toHaveCount(0);
    });
  }
});
