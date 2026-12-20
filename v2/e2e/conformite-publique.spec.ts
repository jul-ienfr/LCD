import { expect, test } from "@playwright/test";

/**
 * T206 — page publique de conformité (US11).
 *
 * Vérifie que chaque obligation affichée porte une source officielle datée,
 * et que la page reste complète sans JavaScript.
 */
test("conformité : obligations et sources datées", async ({ page }) => {
  await page.goto("/conformite");

  await expect(
    page.getByRole("heading", { name: "Les obligations d'un meublé de tourisme" }),
  ).toBeVisible();

  const attendues = [
    "Numéro d'enregistrement en mairie",
    "Diagnostic de performance énergétique (DPE) et GES",
    "Règlement de copropriété et changement d'usage",
    "Taxe de séjour",
    "Fiche individuelle de police des voyageurs étrangers",
  ];
  for (const titre of attendues) {
    await expect(page.getByRole("heading", { name: titre })).toBeVisible();
  }

  const sources = page.locator('a[href^="https://"][target="_blank"]');
  await expect(sources).toHaveCount(attendues.length);
  for (let index = 0; index < attendues.length; index += 1) {
    const lien = sources.nth(index);
    await expect(lien).toHaveAttribute("rel", /noopener/);
    await expect(lien).toHaveAttribute("href", /^https:\/\/[^ ]+$/);
  }

  // FR-086 : chaque obligation affiche la date de mise à jour de l'éditeur et la
  // date de consultation par LCD.
  await expect(page.getByText(/Page mise à jour le .*·/)).toHaveCount(
    attendues.length,
  );
  await expect(page.getByText(/consultée par LCD le /)).toHaveCount(
    attendues.length,
  );

  // La page ne certifie rien : le périmètre est dit explicitement.
  await expect(
    page.getByRole("heading", { name: "Ce que cette page ne dit pas" }),
  ).toBeVisible();
});

test("conformité : les obligations suivent la langue demandée", async ({ page }) => {
  await page.goto("/conformite?lang=en");

  await expect(
    page.getByRole("heading", { name: "The obligations of a furnished tourist rental" }),
  ).toBeVisible();

  const attendues = [
    "Registration number with the town hall",
    "Energy performance certificate (DPE) and greenhouse gas (GES) rating",
    "Co-ownership rules and change of use",
    "Tourist tax",
    "Individual police form for foreign travellers",
  ];
  for (const titre of attendues) {
    await expect(page.getByRole("heading", { name: titre })).toBeVisible();
  }
  await expect(
    page.getByText("No rule appears here without dated evidence", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("Numéro d'enregistrement en mairie"),
  ).toHaveCount(0);
});
