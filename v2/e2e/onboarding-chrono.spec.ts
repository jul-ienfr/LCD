import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";

/**
 * T082 — preuve chronométrée d'un onboarding complet (spec 009, US3).
 *
 * Un espace neuf est créé par la supervision (tenant + administrateur + premier
 * logement), puis son administrateur franchit les étapes réelles de
 * l'onboarding dans l'interface : copropriété vérifiée, publication, réservation
 * test. Le chrono affiché doit être terminé et rester sous 30 minutes.
 *
 * L'espace créé est supprimé en fin de test (cascade sur ses données).
 */

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "[EMAIL_3]";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";
const SUFFIX = Date.now();
const SLUG = `e2e-onb-${SUFFIX}`;
const ADMIN_NEUF = `onb-${SUFFIX}@example.test`;
const MOT_DE_PASSE_NEUF = `Onb-${SUFFIX}-2026!`;
const LOGEMENT_CODE = `onb-log-${SUFFIX}`;
const LOGEMENT_NOM = `Onboarding ${SUFFIX}`;

let sql: ReturnType<typeof postgres> | null = null;
let roleAvant: string | null = null;

test.beforeAll(async () => {
  const url =
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgres://lcd:lcd@127.0.0.1:5432/lcd";
  sql = postgres(url, { max: 1, prepare: false });
  // Le seed ne garantit pas le mot de passe du compte super-admin : on élève
  // temporairement l'admin connu, dont le mot de passe est celui de la suite.
  const [admin] = (await sql`
    select role from users where email = ${ADMIN_EMAIL}
  `) as [{ role: string }?];
  if (!admin) throw new Error("Admin seed absent : lancer db:seed.");
  roleAvant = admin.role;
  await sql`update users set role = 'super_admin' where email = ${ADMIN_EMAIL}`;
});

test.afterAll(async () => {
  if (!sql) return;
  if (roleAvant) {
    await sql`update users set role = ${roleAvant} where email = ${ADMIN_EMAIL}`;
  }
  await sql`delete from audit_logs where tenant_id in
            (select id from tenants where slug = ${SLUG})`;
  await sql`delete from reservations where tenant_id in
            (select id from tenants where slug = ${SLUG})`;
  await sql`delete from logements where tenant_id in
            (select id from tenants where slug = ${SLUG})`;
  await sql`delete from users where email = ${ADMIN_NEUF}`;
  await sql`delete from tenants where slug = ${SLUG}`;
  await sql.end();
  sql = null;
});

async function connexion(page: Page, email: string, motDePasse: string) {
  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', email);
  await page.fill('input[type="password"]', motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

test("onboarding : espace neuf complet en moins de 30 minutes", async ({
  browser,
}) => {
  test.setTimeout(120_000);

  // 1. Super-admin : créer l'espace et son premier logement, dans un contexte
  //    qui sera fermé ensuite (le nouvel administrateur ouvre sa session).
  const contexteSuper = await browser.newContext();
  let page = await contexteSuper.newPage();
  await connexion(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await expect(page).toHaveURL(/\/hote$/);
  const pageSuper = page;
  await pageSuper.goto("/supervision/espaces");
  await expect(pageSuper).toHaveURL(/\/supervision\/espaces/);
  await pageSuper.fill('input[name="slug"]', SLUG);
  await pageSuper.fill('input[name="nom"]', `Espace onboarding ${SUFFIX}`);
  await pageSuper.fill('input[name="adminNom"]', `Admin Onboarding ${SUFFIX}`);
  await pageSuper.fill('input[name="adminEmail"]', ADMIN_NEUF);
  await pageSuper.fill('input[name="adminPassword"]', MOT_DE_PASSE_NEUF);
  await pageSuper.fill('input[name="logementCode"]', LOGEMENT_CODE);
  await pageSuper.fill('input[name="logementNom"]', LOGEMENT_NOM);
  await pageSuper.fill('input[name="logementAdresse"]', "12 rue du Port, La Rochelle");
  await pageSuper.getByRole("button", { name: /Créer l’espace|Créer l'espace/ }).click();
  await expect(pageSuper.getByText(new RegExp(`Espace « .* » créé`))).toBeVisible();

  // Le nouvel administrateur prend la main dans une session séparée ; le
  // contexte super-admin est fermé (cookies et page avec).
  await contexteSuper.close();
  const contexteNeuf = await browser.newContext();
  // L'interface du nouvel espace doit être en français : le test lit des
  // libellés français et le cookie de langue est propre au navigateur.
  await contexteNeuf.addCookies([
    {
      name: "lcd_langue",
      value: "fr",
      url: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:4173",
    },
  ]);
  page = await contexteNeuf.newPage();
  await connexion(page, ADMIN_NEUF, MOT_DE_PASSE_NEUF);
  await expect(page).toHaveURL(/\/hote$/);

  // 2. Onboarding : copropriété vérifiée.
  // Un espace neuf n'a qu'un logement : le sélecteur n'affiche pas de lien,
  // l'identifiant est porté par les formulaires de la page.
  await page.goto("/hote/onboarding");
  await expect(
    page.getByRole("heading", { name: `Avancement — ${LOGEMENT_NOM}` }),
  ).toBeVisible();
  const logementIdCache = await page
    .locator('form input[name="logementId"]')
    .first()
    .getAttribute("value");
  expect(logementIdCache).toBeTruthy();
  const href = `/hote/onboarding?logement=${logementIdCache}`;
  await page.goto(href);
  await expect(page.getByText("Chrono d’onboarding")).toBeVisible();
  await page
    .getByRole("checkbox", { name: /Règlement, PV et accord du syndic/ })
    .check();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(
    page.getByText("Vérification copropriété enregistrée."),
  ).toBeVisible();

  // 3. Publication du logement.
  await page.getByRole("button", { name: "Publier le logement" }).click();
  await expect(page.getByText("Publication mise à jour.")).toBeVisible();

  // 4. Réservation test : dernière étape du chrono.
  await page.goto("/hote/onboarding/reservation-test");
  const option = page.locator(`select[name="logementId"] option`, {
    hasText: LOGEMENT_NOM,
  });
  const logementId = await option.getAttribute("value");
  expect(logementId).toBeTruthy();
  await page.selectOption('select[name="logementId"]', logementId!);
  await page.getByRole("button", { name: /Créer la réservation test/i }).click();
  await expect(page.getByText(/Réservation test .* créée/i)).toBeVisible();

  // 5. Chrono terminé et sous 30 minutes.
  await page.goto(href!);
  await expect(page.getByText("Chrono d’onboarding")).toBeVisible();

  const [tenant] = (await sql!`
    select t.id, t.created_at,
           (select min(created_at) from audit_logs a
             where a.tenant_id = t.id and a.action = 'reservation.test_creer') as etape_finale
    from tenants t where t.slug = ${SLUG}
  `) as [{ id: string; created_at: Date; etape_finale: Date | null }];
  expect(tenant?.etape_finale).toBeTruthy();
  const dureeMs =
    new Date(tenant.etape_finale!).getTime() - new Date(tenant.created_at).getTime();
  expect(dureeMs).toBeGreaterThan(0);
  expect(dureeMs).toBeLessThan(30 * 60 * 1000);

  // Le chrono affiché est bien terminé (les cinq jalons sont présents).
  await expect(page.getByText("Terminé")).toBeVisible();
});