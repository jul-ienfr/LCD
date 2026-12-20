import { expect, test } from "@playwright/test";

test.describe("pages publiques sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("aide : rôles, espaces et limites consultables", async ({ page }) => {
    await page.goto("/aide");
    await expect(
      page.getByRole("heading", { level: 1, name: /Comment fonctionne/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("cell", { name: "Administrateur", exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Mentions légales", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Mentions légales & CGV" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Aucun encaissement de carte bancaire/),
    ).toBeVisible();
  });

  test("légales : éditeur réel ou marqué à compléter", async ({ page }) => {
    await page.goto("/legales");
    await expect(
      page.getByRole("heading", { level: 1, name: /Mentions légales/ }),
    ).toBeVisible();
    await expect(page.getByText("SIREN", { exact: true })).toBeVisible();
    const contenu = await page.locator("main").innerText();
    expect(contenu).toMatch(/À compléter|\b\d{9}\b/);
    expect(contenu).not.toMatch(/Squelette/i);
    await expect(page.getByRole("link", { name: "Aide" })).toBeVisible();
  });

  test("légales en anglais : titre, mentions et retour localisés", async ({ page }) => {
    await page.goto("/legales?lang=en");
    await expect(
      page.getByRole("heading", { level: 1, name: /Legal Notice/ }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/Legal Notice/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByText("SIREN", { exact: true })).toBeVisible();
    const contenu = await page.locator("main").innerText();
    expect(contenu).toMatch(/To be completed|\b\d{9}\b/);
    expect(contenu).toMatch(/Version of /);
    expect(contenu).not.toMatch(/Mentions légales/);
    await expect(page.getByRole("link", { name: "Help" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to home" }),
    ).toBeVisible();
  });

  test("légales en arabe : sens de lecture et titre localisés", async ({ page }) => {
    await page.goto("/legales?lang=ar");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(
      page.getByRole("heading", { level: 1, name: /قانوني/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /الرئيسية/ }),
    ).toBeVisible();
  });

  test("développeurs en anglais : documentation localisée", async ({ page }) => {
    await page.goto("/developpeurs?lang=en");
    await expect(page).toHaveTitle(/API LCD v1 — Developers/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(
      page.getByRole("heading", { level: 2, name: "Authentication" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Manage my keys" }),
    ).toBeVisible();
    const contenu = await page.locator("main").innerText();
    expect(contenu).not.toMatch(/Développeurs|Authentification|Gérer mes clés/);
  });

  test("développeurs en arabe : sens de lecture droite à gauche", async ({ page }) => {
    await page.goto("/developpeurs?lang=ar");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("main")).toBeVisible();
  });

  test("galerie design en anglais : composants et libellés localisés", async ({ page }) => {
    await page.goto("/design?lang=en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(
      page.getByRole("heading", { level: 1, name: "Design system" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Buttons" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Primary" })).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Price summary" }),
    ).toBeVisible();
    const contenu = await page.locator("main").innerText();
    expect(contenu).not.toMatch(/Boutons|Primaire|Résumé de prix/);
  });

  test("galerie design en arabe : sens de lecture droite à gauche", async ({ page }) => {
    await page.goto("/design?lang=ar");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(
      page.getByRole("heading", { level: 1, name: "Design system" }),
    ).toBeVisible();
  });

  test("aide, réservation et espace voyageur en arabe : sens de lecture droite à gauche", async ({
    page,
  }) => {
    for (const route of ["/aide?lang=ar", "/reserver?lang=ar", "/voyageur?lang=ar"]) {
      const reponse = await page.goto(route);
      expect(reponse?.status(), route).toBeLessThan(400);
      await expect(page.locator("html"), route).toHaveAttribute("lang", "ar");
      await expect(page.locator("html"), route).toHaveAttribute("dir", "rtl");
      await expect(page.locator("h1"), route).toBeVisible();
    }
  });

  test("mot de passe oublié en anglais : formulaire localisé", async ({ page }) => {
    await page.goto("/mot-de-passe-oublie?lang=en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(
      page.getByRole("heading", { level: 1, name: "Forgot password" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Send link" })).toBeVisible();
    const contenu = await page.locator("main").innerText();
    expect(contenu).not.toMatch(/Mot de passe oublié|Envoyer le lien/);
  });

  test("page hors ligne en anglais : texte localisé", async ({ page }) => {
    await page.goto("/offline?lang=en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(
      page.getByRole("heading", { level: 1, name: "You are offline." }),
    ).toBeVisible();
    const contenu = await page.locator("main").innerText();
    expect(contenu).not.toMatch(/Vous êtes hors connexion/);
  });

  test("l'accueil relie l'aide, la conformité et les mentions légales", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Aide", exact: true }).first(),
    ).toHaveAttribute("href", "/aide");
    await expect(
      page.getByRole("link", { name: "Conformité", exact: true }).first(),
    ).toHaveAttribute("href", "/conformite");
    await expect(
      page.getByRole("link", { name: "Mentions légales", exact: true }).first(),
    ).toHaveAttribute("href", "/legales");
  });

  test("pied de page en anglais : conformité localisée", async ({ page }) => {
    await page.goto("/aide?lang=en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(
      page.getByRole("link", { name: "Compliance", exact: true }),
    ).toHaveAttribute("href", "/conformite");
    const contenu = await page.locator("footer").innerText();
    expect(contenu).not.toMatch(/Conformité/);
  });
});
