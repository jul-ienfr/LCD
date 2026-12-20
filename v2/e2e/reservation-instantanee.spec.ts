import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

test("réservation instantanée : échéancier créé et séjour confirmé", async ({
  page,
}) => {
  const suffix = Date.now();
  const code = `instant-e2e-${suffix}`;
  const nom = `Instant E2E ${suffix}`;
  const email = `instant-${suffix}@example.test`;

  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  await page.goto("/hote/logements");
  await page.fill('input[name="code"]', code);
  await page.fill('input[name="nom"]', nom);
  // Défaut = instantané ; on le laisse tel quel.
  await page.getByRole("button", { name: "Créer le logement" }).click();
  await expect(page.getByText(`Logement « ${code} » créé.`)).toBeVisible();

  await page.goto("/hote/onboarding");
  await page.getByRole("link", { name: nom, exact: true }).click();
  await expect(page).toHaveURL(/\/hote\/onboarding\?logement=/);
  await page
    .getByRole("checkbox", { name: /Règlement, PV et accord du syndic/ })
    .check();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(
    page.getByText("Vérification copropriété enregistrée."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Publier le logement" }).click();
  await expect(page.getByText("Publication mise à jour.")).toBeVisible();

  await page.goto("/hote/prix?mois=2027-03");
  await page.selectOption('select[name="logement"]', { label: nom });
  await page.getByRole("button", { name: "Afficher" }).click();
  await page.waitForURL(/logement=/);

  for (const [date, prix] of [
    ["2027-03-01", "100"],
    ["2027-03-02", "120"],
    ["2027-03-03", "120"],
  ] as const) {
    await page.fill('input[name="date"]', date);
    await page.fill('input[name="prixEuros"]', prix);
    await page.getByRole("button", { name: "Enregistrer le prix" }).click();
    await expect(page.getByText(`Prix du ${date} enregistré`)).toBeVisible();
  }

  await page.goto("/reserver?tenant=lcd");
  const carte = page.locator("li").filter({ hasText: nom });
  await carte.getByRole("link", { name: "Voir les disponibilités" }).click();
  await expect(page.getByRole("heading", { name: nom })).toBeVisible();

  await page.fill('input[name="debut"]', "2027-03-01");
  await page.fill('input[name="fin"]', "2027-03-04");
  await page.fill('input[name="voyageurs"]', "2");
  await page.getByRole("button", { name: "Calculer le prix" }).click();
  await expect(page.getByText("3 nuits · 340,00 € estimés")).toBeVisible();

  await page.fill('input[name="nom"]', "Camille Instant");
  await page.fill('input[name="email"]', email);
  await page.getByRole("button", { name: "Envoyer la demande" }).click();

  await page.getByRole("link", { name: /Voir le récapitulatif/ }).click();
  await expect(page).toHaveURL(/\/reserver\/DIR-/);
  await expect(
    page.getByRole("heading", { name: "Votre séjour", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Votre séjour est confirmé")).toBeVisible();
  await expect(page.getByText("Acompte", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Solde", { exact: false }).first()).toBeVisible();
});
