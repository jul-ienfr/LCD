import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "[EMAIL_3]";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

/** Navigation robuste : rejoue en cas d'`ERR_ABORTED` du routeur client. */
async function aller(page: import("@playwright/test").Page, url: string) {
  await expect(async () => {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  }).toPass({ timeout: 20_000 });
}

/**
 * Spec 007 — parcours complet de l'écran Portes, sans box Home Assistant :
 * déclarer un site, un intercom, une porte, l'associer à un logement, et
 * observer le refus HTTPS. La box reste « hors ligne », ce qui est attendu.
 */
test("Portes : site, intercom, porte et association depuis l'écran", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const suffixe = Date.now().toString(36);
  const codeSite = `e2e_site_${suffixe}`;
  // Nom unique : deux exécutions ne doivent pas se disputer la même section.
  const nomSite = `Site E2E ${suffixe}`;

  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  await aller(page, "/hote/portes");
  await expect(
    page.getByRole("heading", { name: "Portes et intercoms", level: 1 }),
  ).toBeVisible();

  // 1. Refus d'une adresse non HTTPS : le micro exige un contexte sûr.
  const formulaireSite = page.locator('form[action="?/creerSite"]');
  await formulaireSite.locator('input[name="code"]').fill(`${codeSite}_http`);
  await formulaireSite.locator('input[name="nom"]').fill("Site HTTP");
  await formulaireSite.locator('input[name="boxId"]').fill(`box_${suffixe}_http`);
  await formulaireSite.locator('input[name="baseUrl"]').fill("http://ha.test");
  await formulaireSite.getByRole("button", { name: "Enregistrer" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "https://" }),
  ).toBeVisible();

  // 2. Création valide.
  await formulaireSite.locator('input[name="code"]').fill(codeSite);
  await formulaireSite.locator('input[name="nom"]').fill(nomSite);
  await formulaireSite.locator('input[name="boxId"]').fill(`box_${suffixe}`);
  await formulaireSite
    .locator('input[name="baseUrl"]')
    .fill("https://ha.e2e.test");
  await formulaireSite.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toContainText("Site déclaré");

  const sectionSite = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: nomSite, exact: true }) });
  await expect(sectionSite).toBeVisible();
  // Aucune box joignable ici : le site doit dire « Hors ligne », pas planter.
  await expect(sectionSite.getByText("Hors ligne")).toBeVisible();

  // 3. Intercom (identifiant unique par exécution).
  const deviceId = 900000 + (Date.now() % 90000);
  const formulaireIntercom = sectionSite.locator(
    'form[action="?/creerIntercom"]',
  );
  await formulaireIntercom.locator('input[name="libelle"]').fill("Hall E2E");
  await formulaireIntercom
    .locator('input[name="deviceApiId"]')
    .fill(String(deviceId));
  await formulaireIntercom
    .locator('select[name="kind"]')
    .selectOption("audio");
  await formulaireIntercom
    .getByRole("button", { name: "Déclarer un intercom" })
    .click();
  await expect(page.getByRole("status")).toContainText("Intercom déclaré");
  // Modèle audio : la vidéo doit être annoncée indisponible, pas masquée.
  await expect(
    sectionSite.getByText("Vidéo indisponible sur ce modèle."),
  ).toBeVisible();

  // 4. Porte rattachée à cet intercom.
  const formulairePorte = sectionSite.locator('form[action="?/creerPorte"]');
  await formulairePorte.locator('input[name="code"]').fill("hall");
  await formulairePorte
    .locator('select[name="type"]')
    .selectOption("gache_immeuble");
  await formulairePorte
    .locator('input[name="scriptCible"]')
    .fill("lcd_ouvrir_porte");
  await formulairePorte
    .locator('select[name="intercomId"]')
    .selectOption({ label: "Hall E2E" });
  await formulairePorte
    .getByRole("button", { name: "Déclarer une porte" })
    .click();
  await expect(page.getByRole("status")).toContainText("Porte déclarée");

  // 5. Une porte neuve est « inutilisée » tant qu'aucun logement n'est associé.
  await expect(
    sectionSite.getByText("Aucun logement associé : porte inutilisée."),
  ).toBeVisible();
  // Le profil de garde doit s'annoncer indicatif.
  await expect(
    sectionSite
      .getByText(/Le profil de garde est encore appliqué globalement|cooldown global/)
      .first(),
  ).toBeVisible();

  // 6. Association de tous les logements proposés, si l'espace en a.
  const cases = sectionSite.locator('form[action="?/associer"] input[type="checkbox"]');
  const nombre = await cases.count();
  if (nombre > 0) {
    await cases.first().check();
    await sectionSite
      .locator('form[action="?/associer"]')
      .getByRole("button", { name: "Enregistrer" })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Autorisations enregistrées",
    );

    // 7. Ouverture (US4). Le premier geste ne doit RIEN ouvrir : il n'affiche
    //    que la confirmation. Le second, seul, appelle le service.
    const boutonOuvrir = sectionSite.getByRole("button", { name: "Ouvrir" });
    await expect(boutonOuvrir).toBeVisible();
    await boutonOuvrir.click();
    await expect(
      page.getByText(/Ouvrir la porte « hall » pour/),
    ).toBeVisible();

    // Sans la confirmation explicite, l'action serveur refuse. On vérifie le
    // refus en soumettant le formulaire de confirmation sans le jeton.
    const formulaireConfirmation = page
      .locator('form[action="?/ouvrir"]')
      .first();
    await formulaireConfirmation
      .locator('input[name="confirmation"]')
      .evaluate((el) => el.remove());
    await formulaireConfirmation
      .getByRole("button", { name: "Confirmer l'ouverture" })
      .click();
    await expect(page.getByRole("alert")).toContainText(
      "Confirmez l'ouverture",
    );
  }
});
