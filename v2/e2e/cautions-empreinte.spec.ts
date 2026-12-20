import { expect, test } from "@playwright/test";
import postgres from "postgres";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

let sql: ReturnType<typeof postgres> | null = null;
const suffix = Date.now();
const ref = `CAU-EMP-${suffix}`;

test.beforeAll(async () => {
  const url =
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgres://lcd:lcd@127.0.0.1:5432/lcd";
  sql = postgres(url, { max: 1, prepare: false });

  const [tenant] = (await sql`
    select id from tenants where slug = 'lcd' limit 1
  `) as [{ id: string }?];
  if (!tenant) throw new Error("Tenant lcd absent : lancer db:seed.");

  const [logement] = (await sql`
    select id from logements where tenant_id = ${tenant.id} limit 1
  `) as [{ id: string }?];
  if (!logement) throw new Error("Aucun logement pour le tenant lcd.");

  const [reservation] = (await sql`
    insert into reservations
      (tenant_id, logement_id, ref, client_nom, client_email, voyageurs,
       debut, fin, statut, montant_centimes, source)
    values
      (${tenant.id}, ${logement.id}, ${ref}, 'Caution Empreinte',
       ${`caution-${suffix}@example.test`}, 2, '2027-04-10', '2027-04-14',
       'confirmee', 80000, 'direct')
    returning id
  `) as [{ id: string }];

  await sql`
    insert into cautions
      (tenant_id, reservation_id, montant_centimes, mode, empreinte_id,
       empreinte_statut, mode_autorisation, expire_le, statut)
    values
      (${tenant.id}, ${reservation.id}, 50000, 'empreinte', 'pi_test_e2e',
       'requires_capture', 'etendue', now() + interval '1 day', 'recue')
  `;
});

test.afterAll(async () => {
  if (!sql) return;
  await sql`delete from reservations where ref = ${ref}`;
  await sql.end();
  sql = null;
});

test("cautions : une empreinte affiche capture, libération et renouvellement", async ({
  page,
}) => {
  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  await page.goto("/hote/cautions?mois=2027-04");
  const ligne = page.locator("li").filter({ hasText: ref }).first();

  await expect(ligne).toBeVisible();
  await expect(ligne).toContainText("Autorisation valable jusqu'au");
  await expect(
    ligne.getByRole("button", { name: "Capturer" }),
  ).toBeVisible();
  await expect(
    ligne.getByRole("button", { name: "Libérer l'empreinte" }),
  ).toBeVisible();
  await expect(
    ligne.getByRole("button", { name: "Renouveler l'empreinte" }),
  ).toBeVisible();
});
