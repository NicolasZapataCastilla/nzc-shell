import { test, expect } from "@playwright/test";

test("cobrar cambia el botón a cobrado", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cobrar" }).click();
  await expect(page.getByRole("button")).toHaveText("cobrado");
});
