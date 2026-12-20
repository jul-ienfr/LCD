import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { creerLienGuide } from "../src/domain/guide-voyageur";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";
const REF = `GUIDE-QR-${Date.now()}`;
const LIEU = `Chez Marcel ${Date.now()}`;
const SLUG_B = `guide-b-${Date.now()}`;
const SECRET = process.env.BETTER_AUTH_SECRET ?? "";

let sql: ReturnType<typeof postgres> | null = null;
let logementId = "";
let tenantId = "";
let reservationId = "";
let tenantB = "";
let logementB = "";
let reservationB = "";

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
  tenantId = tenant.id;
  const [logement] = (await sql`
    select id from logements where tenant_id = ${tenant.id} limit 1
  `) as [{ id: string }?];
  if (!logement) throw new Error("Aucun logement pour le tenant lcd.");
  logementId = logement.id;
  const [reservation] = (await sql`
    insert into reservations
      (tenant_id, logement_id, ref, client_nom, client_email, voyageurs,
       debut, fin, statut, montant_centimes, source)
    values
      (${tenant.id}, ${logement.id}, ${REF}, 'Guide QR', 'guide-qr@example.test',
       2, '2027-06-10', '2027-06-14', 'confirmee', 60000, 'direct')
    returning id
  `) as [{ id: string }];
  reservationId = reservation.id;
  await sql`
    insert into recommandations_guide
      (tenant_id, logement_id, nom, categorie, adresse, visible_guide, ordre)
    values
      (${tenant.id}, ${logement.id}, ${LIEU}, 'restaurant',
       '1 rue du Test, 17000 La Rochelle', true, 0)
  `;

  // Deuxième espace : sert à prouver l'isolation cross-tenant du lien guide.
  const [autreTenant] = (await sql`
    insert into tenants (slug, nom, adresse)
    values (${SLUG_B}, 'Guide B', '2 rue du Test, 17000 La Rochelle')
    returning id
  `) as [{ id: string }];
  tenantB = autreTenant.id;
  const [autreLogement] = (await sql`
    insert into logements (tenant_id, code, nom, publication)
    values (${tenantB}, 'B-1', 'Logement B', 'publie')
    returning id
  `) as [{ id: string }];
  logementB = autreLogement.id;
  const [autreReservation] = (await sql`
    insert into reservations
      (tenant_id, logement_id, ref, client_nom, client_email, voyageurs,
       debut, fin, statut, montant_centimes, source)
    values
      (${tenantB}, ${logementB}, ${`GUIDE-B-${REF}`}, 'Guide B',
       'guide-b@example.test', 2, '2027-07-10', '2027-07-14', 'confirmee',
       60000, 'direct')
    returning id
  `) as [{ id: string }];
  reservationB = autreReservation.id;
});

test.afterAll(async () => {
  if (!sql) return;
  await sql`delete from reservations where ref = ${REF}`;
  await sql`delete from recommandations_guide where nom = ${LIEU}`;
  if (tenantB) await sql`delete from tenants where id = ${tenantB}`;
  await sql.end();
  sql = null;
});

test("guide : QR du séjour et export PDF", async ({
  page,
  context,
  javaScriptEnabled,
}) => {
  test.skip(!SECRET, "BETTER_AUTH_SECRET absent : liens guide non signables.");
  test.setTimeout(60_000);
  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  await page.goto(`/hote/logements/${logementId}/guide`);
  await expect(page.getByRole("heading", { name: "QR du guide" })).toBeVisible();
  const qr = page.getByAltText("QR code du guide pour le séjour sélectionné");
  await expect(qr).toBeVisible();
  const source = await qr.getAttribute("src");
  expect(source).toContain("data:image/png;base64,");

  const lien = page.getByRole("link", { name: "Ouvrir le lien du guide" });
  await expect(lien).toHaveAttribute("href", /\/guide\//);
  const guideHref = await lien.getAttribute("href");
  expect(guideHref).toBeTruthy();

  const urlGuide = new URL(guideHref!);
  const segments = urlGuide.pathname.split("/");
  const [charge, signature] = (segments[2] ?? "").split(".");
  segments[2] = `${charge}.${signature?.[0] === "A" ? "B" : "A"}${signature?.slice(1) ?? ""}`;
  urlGuide.pathname = segments.join("/");
  await page.goto(urlGuide.toString());
  await expect(page.getByRole("heading", { name: "Lien indisponible" })).toBeVisible();

  // Token expiré : signé mais hors fenêtre.
  const expire = creerLienGuide(
    SECRET,
    {
      tenantId,
      logementId,
      reservationId,
      exp: Math.floor(Date.now() / 1000) - 60,
    },
  );
  await page.goto(`/guide/${expire}`);
  await expect(page.getByRole("heading", { name: "Lien indisponible" })).toBeVisible();

  // Cross-tenant : un payload du tenant A ne peut pas ouvrir le logement B.
  const croise = creerLienGuide(SECRET, {
    tenantId,
    logementId: logementB,
    reservationId: reservationB,
  });
  await page.goto(`/guide/${croise}`);
  await expect(page.getByRole("heading", { name: "Lien indisponible" })).toBeVisible();

  const legitimeB = creerLienGuide(SECRET, {
    tenantId: tenantB,
    logementId: logementB,
    reservationId: reservationB,
  });
  await page.goto(`/guide/${legitimeB}`);
  await expect(
    page.getByRole("heading", { name: "Guide — Logement B" }),
  ).toBeVisible();

  await page.goto(guideHref!);
  await expect(page.getByRole("heading", { name: "Nos adresses" })).toBeVisible();
  await expect(page.getByText(LIEU)).toBeVisible();
  await page.fill('textarea[name="messageHote"]', "Bonjour, une question sur le wifi.");
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByText("Message envoyé à votre hôte.")).toBeVisible();

  if (javaScriptEnabled) {
    // Le guide public est mis en cache réseau-d'abord : une fois consulté,
    // il reste lisible sans réseau.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    if (
      !(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    ) {
      await page.reload();
    }
    await page.goto(guideHref!);
    await context.setOffline(true);
    await page.goto(guideHref!);
    await expect(
      page.getByRole("heading", { name: /^Guide —/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Nos adresses" }),
    ).toBeVisible();
    await context.setOffline(false);
  }

  await page.goto("/hote/messages");
  await expect(page.getByText("Bonjour, une question sur le wifi.").first()).toBeVisible();

  const reponse = await page.request.get(
    `/hote/logements/${logementId}/guide/pdf?langue=fr`,
  );
  expect(reponse.status()).toBe(200);
  expect(reponse.headers()["content-type"]).toContain("application/pdf");
  const corps = await reponse.body();
  expect(corps.subarray(0, 4).toString()).toBe("%PDF");
});
