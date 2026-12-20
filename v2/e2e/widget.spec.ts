import { expect, test } from "@playwright/test";

test.skip(
  ({ javaScriptEnabled }) => !javaScriptEnabled,
  "Le widget exige JavaScript.",
);

test("widget : snippet, thème et attribution UTM", async ({ page }) => {
  await page.goto("/?utm_source=instagram&utm_medium=social&code=ETE26");
  await page.evaluate(() => {
    const script = document.createElement("script");
    script.src = "/widget.js";
    script.dataset.tenant = "lcd";
    script.dataset.theme = "sombre";
    document.body.appendChild(script);
  });

  const iframe = page.locator("iframe");
  await expect(iframe).toHaveAttribute("title", "Réserver un séjour");
  const source = await iframe.getAttribute("src");
  expect(source).toContain("/api/widget?");
  expect(source).toContain("tenant=lcd");
  expect(source).toContain("theme=sombre");
  expect(source).toContain("utm_source=instagram");
  expect(source).toContain("utm_medium=social");
  expect(source).toContain("code=ETE26");

  await page.goto("/api/widget?tenant=lcd&theme=sombre&utm_source=instagram");
  const html = await page.content();
  expect(html).toContain('data-theme="sombre"');
  expect(html).toContain('name="utm_source" value="instagram"');
  await expect(page.getByRole("heading", { name: /Réserver chez/ })).toBeVisible();

  const clair = await page.request.get("/api/widget?tenant=lcd&theme=inconnu");
  expect(await clair.text()).toContain('data-theme="auto"');
});
