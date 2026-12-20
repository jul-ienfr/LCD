import { expect, test } from "@playwright/test";

test("tarifs : trois offres et calculateur sans JavaScript", async ({ page }) => {
  await page.goto("/tarifs?logements=3&ca=3000");

  await expect(page.getByRole("heading", { name: /Confiez, pilotez/ })).toBeVisible();
  for (const nom of ["FULL", "PILOTAGE", "KIT"]) {
    await expect(page.getByRole("heading", { name: nom, exact: true })).toBeVisible();
  }

  // 3 × 149 €/mois pour PILOTAGE.
  await expect(page.getByRole("cell", { name: "447 €" })).toBeVisible();
  await expect(page.getByText("3 logements × 149 €/mois.").first()).toBeVisible();

  // Le calculateur reste un formulaire GET natif.
  const formulaire = page.locator('form[method="GET"]').first();
  await expect(formulaire).toBeVisible();
  await formulaire.locator('input[name="logements"]').fill("2");
  await formulaire.getByRole("button", { name: "Calculer" }).click();
  await expect(page).toHaveURL(/logements=2/);
  await expect(page.getByRole("cell", { name: "298 €" })).toBeVisible();

  // Calculateur d'économie OTA, sans JavaScript.
  await expect(
    page.getByRole("heading", { name: "Combien coûte une OTA ?" }),
  ).toBeVisible();
  const ota = page.locator('form[method="GET"]').nth(1);
  await ota.locator('input[name="prix"]').fill("100");
  await ota.locator('input[name="nuits"]').fill("100");
  await ota.locator('input[name="commission"]').fill("15");
  await ota.getByRole("button", { name: "Comparer" }).click();
  await expect(page).toHaveURL(/commission=15/);
  await expect(page.locator("[data-economie-ota]")).toContainText("€");

  // Comparateur direct vs OTA : deux prix saisis, écart arithmétique.
  const comparateur = page.locator('form[method="GET"]').nth(2);
  await comparateur.locator('input[name="prixDirect"]').fill("90");
  await comparateur.locator('input[name="prixOta"]').fill("100");
  await comparateur.getByRole("button", { name: "Comparer" }).click();
  await expect(page).toHaveURL(/prixDirect=90/);
  await expect(page.locator("[data-comparateur-direct-ota]")).toContainText(
    "10",
  );
});
