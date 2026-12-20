import { expect, test, type Page } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

async function connexion(page: Page) {
  await page.goto("/login");
  await page.fill('input[name="email"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);
}

/**
 * Spec 010, T096 — RTL staff en arabe : l'accueil, le planning et les
 * factures passent en `lang="ar" dir="rtl"`, contenu compris.
 */
test("staff en arabe : sens de lecture droite à gauche sur l'accueil, le planning et les factures", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await connexion(page);
  for (const route of ["/hote?lang=ar", "/hote/planning?lang=ar", "/hote/factures?lang=ar"]) {
    const reponse = await page.goto(route);
    expect(reponse?.status(), route).toBeLessThan(400);
    await expect(page.locator("html"), route).toHaveAttribute("lang", "ar");
    await expect(page.locator("html"), route).toHaveAttribute("dir", "rtl");
    const contenu = page.locator("main").first();
    await expect(contenu, route).toBeVisible();
    const direction = await contenu.evaluate((element) => getComputedStyle(element).direction);
    expect(direction, route).toBe("rtl");
  }
});
