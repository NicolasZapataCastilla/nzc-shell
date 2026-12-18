import { test, expect } from "@playwright/test";

test("la página abre y dice ok", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading")).toHaveText("ok");
});

test("cobrar cambia el botón a cobrado", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cobrar" }).click();
  await expect(page.getByRole("button")).toHaveText("cobrado");
});

test("sin conexión la página no carga", async ({ page, context }) => {
  await context.setOffline(true);
  await expect(page.goto("/")).rejects.toThrow();
});
