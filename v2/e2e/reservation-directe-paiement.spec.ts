import { expect, test } from "@playwright/test";
import postgres from "postgres";

const SLUG = "reservation-e2e";
const LOGEMENT_CODE = "E2E-1";
const DEBUT = "2027-01-10";
const FIN = "2027-01-17";

let sql: ReturnType<typeof postgres> | null = null;
let logementId = "";
let refCree = "";

test.describe.configure({ mode: "serial" });

test.describe("réservation directe et paiement sans JavaScript", () => {
  test.use({ javaScriptEnabled: false, locale: "fr-FR" });

  test.beforeAll(async () => {
    const url =
      process.env.MIGRATION_DATABASE_URL ??
      process.env.DATABASE_URL ??
      "postgres://lcd:lcd@127.0.0.1:5432/lcd";
    sql = postgres(url, { max: 1, prepare: false });

    await sql`delete from tenants where slug = ${SLUG}`;
    const [tenant] = (await sql`
      insert into tenants (slug, nom, adresse)
      values (${SLUG}, 'Démo Paiement E2E', '2 rue du Test, 17000 La Rochelle')
      returning id
    `) as [{ id: string }];
    const [logement] = (await sql`
      insert into logements
        (tenant_id, code, nom, publication, mode_reservation, capacite_max,
         statut, copro_verifiee)
      values
        (${tenant.id}, ${LOGEMENT_CODE}, 'Villa Paiement', 'publiee', 'instant', 4,
         'actif', true)
      returning id
    `) as [{ id: string }];
    logementId = logement.id;
    // Seuls les tarifs sont préparés : la réservation et ses échéances sont
    // créées par le parcours public, jamais par SQL (T050).
    await sql`
      insert into tarifs (tenant_id, logement_id, date, prix_centimes)
      select ${tenant.id}, ${logementId}, jour::date, 12000
      from generate_series('2027-01-10'::date, '2027-01-16'::date, '1 day') jour
    `;
  });

  test.afterAll(async () => {
    if (!sql) return;
    await sql`delete from tenants where slug = ${SLUG}`;
    await sql.end();
    sql = null;
  });

  test("crée la réservation par le parcours public et affiche les échéances", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto(`/reserver?tenant=${SLUG}&logement=${logementId}`);

    await page.locator('input[name="debut"]').first().fill(DEBUT);
    await page.locator('input[name="fin"]').first().fill(FIN);
    await page.locator('input[name="voyageurs"]').first().fill("2");
    await page.getByRole("button", { name: "Calculer le prix" }).click();

    await page.fill('input[name="nom"]', "Camille Test");
    await page.fill('input[name="email"]', "camille@example.test");
    await page.getByRole("button", { name: "Envoyer la demande" }).click();

    await expect(page).toHaveURL(/[?&]ok=DIR-/);
    refCree = new URL(page.url()).searchParams.get("ok") ?? "";
    expect(refCree).toMatch(/^DIR-/);

    await page.goto(`/reserver/${refCree}?tenant=${SLUG}`);

    await expect(
      page.getByRole("heading", { name: "Votre séjour" }).first(),
    ).toBeVisible();
    await expect(page.getByText(refCree)).toBeVisible();
    await expect(
      page.getByText("Acompte", { exact: false }).first(),
    ).toBeVisible();
    await expect(page.getByText("Solde", { exact: false }).first()).toBeVisible();

    const [echeance] = (await sql!`
      select exigible_le::text as exigible_le from echeances_paiement
      where reservation_id = (
        select id from reservations where ref = ${refCree}
      ) and type = 'acompte'
    `) as [{ exigible_le: string }?];
    expect(echeance?.exigible_le).toBeTruthy();
    await expect(
      page.getByText(`Échéance du ${echeance!.exigible_le}`).first(),
    ).toBeVisible();
  });

  test("propose le paiement ou explique qu'il est indisponible", async ({
    page,
  }) => {
    test.skip(!refCree, "Réservation publique non créée.");
    await page.goto(`/reserver/${refCree}?tenant=${SLUG}`);
    const payer = page.getByRole("button", { name: "Payer" });
    const indisponible = page.getByText("Paiement en ligne bientôt disponible");
    await expect(payer.or(indisponible).first()).toBeVisible();
  });

  test("refuse une réservation inconnue proprement", async ({ page }) => {
    const reponse = await page.goto(`/reserver/DIR-INCONNU?tenant=${SLUG}`);
    expect(reponse?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "Réservation introuvable" }),
    ).toBeVisible();
  });

  test("l'endpoint de paiement répond sans fuite de secret", async ({
    request,
  }) => {
    test.skip(!refCree, "Réservation publique non créée.");
    const reponse = await request.post(`/reserver/${refCree}/checkout`, {
      form: { tenant: SLUG },
    });
    expect([200, 503, 502]).toContain(reponse.status());
    const corps = await reponse.text();
    expect(corps).not.toContain("sk_");
    expect(corps).not.toContain("whsec_");
  });
});
