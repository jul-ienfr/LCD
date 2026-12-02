import { expect, test } from "@playwright/test";
import { codeTotp, secretDepuisUri } from "./totp";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

test("2FA : activation TOTP, connexion en deux étapes et désactivation", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  const suffix = Date.now();
  const nom = `2FA E2E ${suffix}`;
  const email = `deux-facteurs-${suffix}@lcd.test`;
  const motDePasse = `DeuxFacteurs-${suffix}!`;

  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  await page.goto("/hote/utilisateurs");
  await page.fill('input[name="name"]', nom);
  await page.fill('input[name="email"]', email);
  await page.selectOption('select[name="role"]', "hote");
  await page.fill('input[name="password"]', motDePasse);
  await page.getByRole("button", { name: "Créer le compte" }).click();
  await expect(page.getByText(`Compte créé pour ${email}.`)).toBeVisible();

  const contexte = await browser.newContext();
  const page2 = await contexte.newPage();
  await page2.goto("/login");
  await page2.fill('input[name="email"][autocomplete="username"]', email);
  await page2.fill('input[type="password"]', motDePasse);
  await page2.getByRole("button", { name: "Se connecter" }).click();
  await expect(page2).toHaveURL(/\/hote$/);

  // Activation : le QR code contient l'URI otpauth avec le secret.
  await page2.goto("/hote/securite");
  const section2fa = page2
    .locator("section")
    .filter({ hasText: "Authentification à deux facteurs" });
  await section2fa.locator('input[type="password"]').fill(motDePasse);
  await section2fa.getByRole("button", { name: "Activer la 2FA" }).click();
  await expect(section2fa.locator("code")).toContainText("otpauth://");

  const uri = (await section2fa.locator("code").textContent()) ?? "";
  const secret = secretDepuisUri(uri);
  const codeActivation = codeTotp(secret);
  await section2fa
    .locator('input[autocomplete="one-time-code"]')
    .fill(codeActivation);
  await section2fa
    .getByRole("button", { name: "Vérifier et activer" })
    .click();
  await expect(
    section2fa.getByText("2FA activée. Conservez vos codes de secours."),
  ).toBeVisible();

  // Déconnexion puis reconnexion : le code TOTP est exigé.
  await page2.goto("/hote");
  // Le compte et sa déconnexion vivent dans un `<details>` natif (utilisable
  // sans JavaScript) : il faut ouvrir le menu avant de cliquer.
  const menuCompte = page2
    .locator("details")
    .filter({ has: page2.locator('form[action="/logout"]') });
  await menuCompte.locator("summary").click();
  await menuCompte.getByRole("button", { name: "Quitter" }).click();
  await expect(page2).toHaveURL(/\/login$/);

  await page2.fill('input[name="email"][autocomplete="username"]', email);
  await page2.fill('input[type="password"]', motDePasse);
  await page2.getByRole("button", { name: "Se connecter" }).click();
  await expect(page2).toHaveURL(/\/two-factor$/);

  // Fenêtre suivante : le code d'activation ne peut pas être rejoué.
  const codeConnexion = codeTotp(secret, Date.now() + 30_000);
  await page2
    .locator('input[autocomplete="one-time-code"]')
    .fill(codeConnexion);
  await page2.getByRole("button", { name: "Vérifier" }).click();
  await expect(page2).toHaveURL(/\/hote$/);
  await expect(
    page2.getByRole("heading", { name: `Bonjour ${nom}` }),
  ).toBeVisible();

  // Désactivation avec le mot de passe.
  await page2.goto("/hote/securite");
  const sectionActive = page2
    .locator("section")
    .filter({ hasText: "Authentification à deux facteurs" });
  // FR-039 : le mot de passe n'est demandé qu'après le premier geste, dans la
  // zone de confirmation.
  await sectionActive.getByRole("link", { name: "Désactiver la 2FA" }).click();
  await expect(sectionActive.getByText("Confirmation requise")).toBeVisible();
  await sectionActive.locator('input[type="password"]').fill(motDePasse);
  await sectionActive.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(sectionActive.getByText("2FA désactivée.")).toBeVisible();

  await contexte.close();

  // Nettoyage : le compte de test est désactivé.
  await page.goto("/hote/utilisateurs");
  // La base de recette accumule les comptes des exécutions précédentes : la
  // recherche (FR-026) borne la liste au compte du test, comme le ferait un
  // administrateur, au lieu de dépendre de la page où il tombe. Le champ est
  // visé dans le formulaire de la page : l'en-tête porte aussi un `q`.
  const recherche = page.locator('main form[method="GET"]').filter({
    has: page.locator('input[name="q"]'),
  });
  await recherche.locator('input[name="q"]').fill(email);
  await recherche.getByRole("button", { name: "Rechercher", exact: true }).click();
  const ligne = page.locator("li").filter({ hasText: email });
  await expect(ligne).toBeVisible();
  await ligne.getByRole("link", { name: "Désactiver le compte" }).click();
  await page.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(
    page.getByText(
      `Compte de ${email} désactivé. Ses sessions sont fermées.`,
    ),
  ).toBeVisible();
});
