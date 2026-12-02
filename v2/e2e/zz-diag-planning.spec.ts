import { expect, test } from "@playwright/test";

// Same flow as contrat.spec.ts but with per-step timing and explicit waits.
test("diag contrat precise", async ({ page }) => {
  const t0 = Date.now();
  const suffix = Date.now();
  const code = `ctr-e2e-${suffix}`;
  const nomLogement = `Logement Contrat E2E ${suffix}`;
  const refResa = `ctr-resa-${suffix}`;

  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', process.env.SEED_ADMIN_EMAIL ?? "[EMAIL_2]");
  await page.fill('input[type="password"]', process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);
  console.log("T login", Date.now() - t0);

  await page.goto("/hote/logements");
  await page.fill('input[name="code"]', code);
  await page.fill('input[name="nom"]', nomLogement);
  await page.getByRole("button", { name: "Créer le logement" }).click();
  await expect(page.getByText(`Logement « ${code} » créé.`)).toBeVisible();
  console.log("T logement", Date.now() - t0);

  await page.goto("/hote/planning?mois=2026-12");
  await page.selectOption('select[name="logement"]', { label: nomLogement });
  await page.getByRole("button", { name: "Afficher" }).click();
  await page.waitForURL(/logement=/, { timeout: 15000 }).catch(() => {});
  console.log("T afficher", Date.now() - t0, page.url());
  console.log("create value", await page.locator('select[name="logementId"]').inputValue());

  await page.fill('input[name="ref"]', refResa);
  await page.fill('input[name="clientNom"]', "Camille Contrat");
  await page.fill('input[name="debut"]', "2026-12-01");
  await page.fill('input[name="fin"]', "2026-12-05");
  await page.fill('input[name="montantEuros"]', "500");
  await page.getByRole("button", { name: "Créer la réservation" }).click();
  await page.waitForTimeout(2000);
  console.log("T creer", Date.now() - t0, page.url());
  const alerts = await page.locator('[role="alert"]').allTextContents();
  console.log("ALERTS", JSON.stringify(alerts));
});
