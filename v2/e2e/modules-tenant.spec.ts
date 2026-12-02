/**
 * SC-011 (spec 006) — un module s'active et se désactive par tenant sans
 * redéploiement, preuve de bout en bout.
 *
 * Le test crée un espace par l'écran de supervision (FR-018), puis vérifie la
 * chaîne complète :
 * 1. module « Messagerie » décoché depuis `/supervision/modules` → l'admin de
 *    l'espace qui ouvre `/hote/messages` est renvoyé au tableau de bord avec le
 *    motif affiché, et `/hote/securite` (toujours ouvert) reste accessible ;
 * 2. case recochée → la messagerie revient, sans redéploiement ;
 * 3. module « API partenaires » décoché → une clé API créée par l'admin reçoit
 *    403 `MODULE_DESACTIVE` (le hook ne voit pas les appels à clé).
 *
 * Nettoyage dans un `finally` : la suppression du tenant emporte comptes,
 * logements et clés (cascade) ; aucune donnée de test ne survit au run.
 */
import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local", quiet: true });

const email = process.env.SEED_SUPER_ADMIN_EMAIL ?? "super@lcd.test";
const motDePasse =
  process.env.SEED_SUPER_ADMIN_PASSWORD ??
  process.env.SEED_ADMIN_PASSWORD ??
  "";

test.skip(
  !email || !motDePasse,
  "SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD absents de .env.local",
);

async function supprimerEspace(slug: string) {
  const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) return;
  const sql = postgres(url, {
    max: 1,
    prepare: false,
    ssl: url.includes("sslmode=require") ? "require" : false,
  });
  try {
    await sql`delete from tenants where slug = ${slug}`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Coche ou décoche un module pour un espace, comme le fait la page. */
async function reglerModule(
  page: import("@playwright/test").Page,
  slug: string,
  module: string,
  actif: boolean,
) {
  await page.goto("/supervision/modules");
  await page.waitForLoadState("networkidle");
  const carte = page
    .locator("form")
    .filter({ has: page.getByText(slug, { exact: true }) });
  const caseModule = carte.locator(`input[name="flag.${module}"]`);
  if (actif) await caseModule.check();
  else await caseModule.uncheck();
  // L'hydratation Svelte peut réappliquer l'attribut `checked` si le clic la
  // précède : on vérifie que la case garde l'état voulu avant d'enregistrer,
  // sinon le POST renverrait « tout coché » et le test passerait à côté.
  if (actif) await expect(caseModule).toBeChecked();
  else await expect(caseModule).not.toBeChecked();
  await carte.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Modules enregistrés.")).toBeVisible();
}

test("un module se ferme et se rouvre par espace, sans redéploiement", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const suffix = Date.now();
  const slug = `modules-e2e-${suffix}`;
  const nom = `Espace modules ${suffix}`;
  const adminEmail = `modules-${suffix}@lcd.test`;
  const adminMotDePasse = `Modules-E2E-${suffix}!`;

  try {
    // --- Super-admin : création de l'espace (FR-018) ------------------------
    await page.goto("/login");
    await page.fill('input[name="email"][autocomplete="username"]', email);
    await page.fill('input[type="password"]', motDePasse);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/hote/);

    await page.goto("/supervision/espaces");
    await page.fill('input[name="slug"]', slug);
    await page.fill('input[name="nom"]', nom);
    await page.fill('input[name="adminNom"]', "Admin Modules E2E");
    await page.fill('input[name="adminEmail"]', adminEmail);
    await page.fill('input[name="adminPassword"]', adminMotDePasse);
    await page.fill('input[name="logementCode"]', `log-${suffix}`);
    await page.fill('input[name="logementNom"]', "Logement modules");
    await page.fill('input[name="logementAdresse"]', "1 rue du Test");
    await page.getByRole("button", { name: "Créer l’espace" }).click();
    await expect(page.getByText(`Espace « ${nom} » créé (${slug}).`)).toBeVisible();

    // --- État initial : aucun flag écrit, tous les modules ouverts ----------
    await page.goto("/supervision/modules");
    const carteInitiale = page
      .locator("form")
      .filter({ has: page.getByText(slug, { exact: true }) });
    await expect(
      carteInitiale.getByText("Aucun flag enregistré", { exact: false }),
    ).toBeVisible();
    await expect(carteInitiale.locator('input[name="flag.inbox"]')).toBeChecked();

    // --- Admin de l'espace : messagerie ouverte, clé API utilisable ---------
    const contexte = await browser.newContext();
    const pageAdmin = await contexte.newPage();
    await pageAdmin.goto("/login");
    await pageAdmin.fill('input[name="email"][autocomplete="username"]', adminEmail);
    await pageAdmin.fill('input[type="password"]', adminMotDePasse);
    await pageAdmin.getByRole("button", { name: "Se connecter" }).click();
    await expect(pageAdmin).toHaveURL(/\/hote$/);

    await pageAdmin.goto("/hote/messages");
    await expect(pageAdmin).toHaveURL(/\/hote\/messages/);

    // Clé API créée depuis l'écran réel : c'est la clé qu'un partenaire aurait.
    await pageAdmin.goto("/hote/integrations/api");
    await pageAdmin.fill('input[name="nom"]', "Clé e2e modules");
    await pageAdmin.locator('input[name="scopes"][value="logements:lire"]').check();
    await pageAdmin.getByRole("button", { name: "Générer la clé" }).click();
    const cleApi = (
      (await pageAdmin.locator("[data-cle-clair]").textContent()) ?? ""
    ).trim();
    expect(cleApi.startsWith("lcd_")).toBe(true);

    const avant = await pageAdmin.request.get("/api/v1/logements", {
      headers: { authorization: `Bearer ${cleApi}` },
    });
    expect(avant.status()).toBe(200);

    // --- Fermeture de la messagerie ---------------------------------------
    await reglerModule(page, slug, "inbox", false);

    await pageAdmin.goto("/hote/messages");
    await expect(pageAdmin).toHaveURL(/\/hote\?moduleFerme=inbox/);
    await expect(
      pageAdmin.getByText(
        "Le module « Messagerie » est désactivé pour cet espace.",
        { exact: false },
      ),
    ).toBeVisible();

    // Les chemins toujours ouverts restent joignables : un espace fermé doit
    // rester administrable par son propre admin.
    await pageAdmin.goto("/hote/securite");
    await expect(pageAdmin).toHaveURL(/\/hote\/securite/);
    await pageAdmin.goto("/hote/factures");
    await expect(pageAdmin).toHaveURL(/\/hote\/factures/);

    // --- Fermeture de l'API partenaires -----------------------------------
    await reglerModule(page, slug, "api", false);
    const pendant = await pageAdmin.request.get("/api/v1/logements", {
      headers: { authorization: `Bearer ${cleApi}` },
    });
    expect(pendant.status()).toBe(403);
    expect(await pendant.json()).toMatchObject({
      erreur: { code: "MODULE_DESACTIVE" },
    });

    // --- Réouverture : tout revient sans redéploiement ---------------------
    await reglerModule(page, slug, "inbox", true);
    await reglerModule(page, slug, "api", true);

    await pageAdmin.goto("/hote/messages");
    await expect(pageAdmin).toHaveURL(/\/hote\/messages/);
    const apres = await pageAdmin.request.get("/api/v1/logements", {
      headers: { authorization: `Bearer ${cleApi}` },
    });
    expect(apres.status()).toBe(200);

    await contexte.close();
  } finally {
    await supprimerEspace(slug);
  }
});
