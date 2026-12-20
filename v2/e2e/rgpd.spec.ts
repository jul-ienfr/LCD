import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

const CODES = [
  "reservations",
  "facturation",
  "support",
  "avis",
  "memoire",
  "objets_trouves",
  "tranquillite",
  "depenses",
  "pointages",
  "validations",
];

test("registre RGPD : complétude, persistance et traitement désactivé", async ({
  page,
}) => {
  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  await page.goto("/hote/rgpd");
  await expect(
    page.getByRole("heading", { name: "Registre RGPD" }),
  ).toBeVisible();

  for (const code of CODES) {
    await page.locator(`input[name="actif-${code}"]`).check();
    await page.locator(`input[name="duree-${code}"]`).fill("24");
  }
  await page.fill('input[name="dpoNom"]', "Camille Martin");
  await page.fill('input[name="dpoContact"]', "dpo@lcd.test");
  await page.fill('input[name="hebergement"]', "Union européenne — Paris");
  await page.getByRole("button", { name: "Enregistrer le registre" }).click();

  await expect(page.getByText("Registre enregistré.")).toBeVisible();
  await expect(
    page.getByText("10 / 10 traitements actifs documentés · 100 %"),
  ).toBeVisible();
  await expect(page.getByText("Registre complet")).toBeVisible();

  await page.reload();
  await expect(page.locator('input[name="dpoContact"]')).toHaveValue(
    "dpo@lcd.test",
  );
  await expect(page.locator('input[name="duree-avis"]')).toHaveValue("24");
  await expect(page.getByText("Registre complet")).toBeVisible();

  await page.locator('input[name="actif-avis"]').uncheck();
  await page.getByRole("button", { name: "Enregistrer le registre" }).click();
  await expect(page.getByText("Registre enregistré.")).toBeVisible();
  await expect(
    page.getByText("9 / 9 traitements actifs documentés · 100 %"),
  ).toBeVisible();

  await page.fill('input[name="dpoContact"]', "");
  await page.getByRole("button", { name: "Enregistrer le registre" }).click();
  await expect(page.getByText("Registre enregistré.")).toBeVisible();
  await expect(page.getByText("À compléter")).toBeVisible();
  // Laissez expirer la fenêtre anti-doublon de l'envoi précédent avant de
  // resoumettre un contenu déjà vu : le garde-fou vise le rejeu immédiat,
  // pas une correction après lecture du résultat.
  await page.waitForTimeout(1_200);

  // La restauration de saisie refusée (FR-041) peut réappliquer le DPO vidé
  // par l'envoi précédent : on le resaisit explicitement avant de réactiver avis.
  await page.fill('input[name="dpoContact"]', "dpo@lcd.test");
  await page.locator('input[name="actif-avis"]').check();
  // Ce dernier envoi remet le formulaire exactement dans l'état du premier
  // (contact renseigné, avis actif) : l'empreinte anti-doublon (FR-040) serait
  // identique et le serveur écarterait un envoi pourtant légitime. Une note
  // propre au test rend la soumission distincte, comme le ferait un humain
  // qui retouche le registre entre deux enregistrements.
  await page
    .locator('input[name="notes-validations"]')
    .fill("Enregistré depuis l’e2e.");
  await page.getByRole("button", { name: "Enregistrer le registre" }).click();
  await expect(page.getByText("Registre complet")).toBeVisible();
});
