import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { creerLienGuide } from "../src/domain/guide-voyageur";
import { creerTokenVoyageur } from "../src/lib/voyageur-token";

/**
 * T125 (spec 010) - parcours de bout en bout dans une langue non francaise :
 * reservation en allemand, guide en japonais, incident en arabe (RTL) et
 * e-mail d'avis en portugais.
 *
 * Chaque execution cree un espace dedie (tenant `i18n-parcours-e2e`) supprime
 * avant et apres le fichier : aucune collision avec les donnees de `lcd`.
 */
const SLUG = "i18n-parcours-e2e";
const SUFFIX = Date.now();
const SECRET = process.env.BETTER_AUTH_SECRET ?? "";
const CRON_SECRET = process.env.CRON_SECRET ?? "";
const MAILPIT = "http://127.0.0.1:8025";
const DEBUT = "2027-03-01";
const FIN = "2027-03-04";
const LOGEMENT_NOM = "Logement i18n";
const LIEU_GUIDE = `Chez Kenji ${SUFFIX}`;

function jourParis(offsetJours = 0): string {
  const base = new Date();
  base.setUTCDate(base.getUTCDate() + offsetJours);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
  }).format(base);
}

let sql: ReturnType<typeof postgres> | null = null;
let tenantId = "";
let logementId = "";
let guideToken = "";
let voyageurReservationId = "";
let voyageurToken = "";

test.beforeAll(async () => {
  const url =
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgres://lcd:lcd@127.0.0.1:5432/lcd";
  sql = postgres(url, { max: 1, prepare: false });

  await sql`delete from tenants where slug = ${SLUG}`;
  const [tenant] = (await sql`
    insert into tenants (slug, nom, adresse)
    values (${SLUG}, 'I18n Parcours E2E', '3 rue du Test, 17000 La Rochelle')
    returning id
  `) as [{ id: string }];
  tenantId = tenant.id;

  const [logement] = (await sql`
    insert into logements
      (tenant_id, code, nom, publication, mode_reservation, capacite_max,
       statut, copro_verifiee)
    values
      (${tenantId}, 'I18N-1', ${LOGEMENT_NOM}, 'publiee', 'demande', 4,
       'actif', true)
    returning id
  `) as [{ id: string }];
  logementId = logement.id;

  // Tarifs des trois nuits du sejour allemand (1er au 4 mars 2027).
  await sql`
    insert into tarifs (tenant_id, logement_id, date, prix_centimes)
    select ${tenantId}, ${logementId}, jour::date, 10000
    from generate_series('2027-03-01'::date, '2027-03-03'::date, '1 day') jour
  `;

  // Guide japonais : une adresse visible et un sejour confirme.
  await sql`
    insert into recommandations_guide
      (tenant_id, logement_id, nom, categorie, adresse, visible_guide, ordre)
    values
      (${tenantId}, ${logementId}, ${LIEU_GUIDE}, 'restaurant',
       '1 rue du Test, 17000 La Rochelle', true, 0)
  `;
  const [resaGuide] = (await sql`
    insert into reservations
      (tenant_id, logement_id, ref, client_nom, client_email, langue, voyageurs,
       debut, fin, statut, montant_centimes, source)
    values
      (${tenantId}, ${logementId}, ${`I18N-GUIDE-${SUFFIX}`}, 'Guide Japonais',
       ${`guide-ja-${SUFFIX}@example.test`}, 'ja', 2, '2027-04-10', '2027-04-14',
       'confirmee', 40000, 'direct')
    returning id
  `) as [{ id: string }];

  // Espace voyageur arabe : sejour confirme et jeton signe.
  const [resaVoyageur] = (await sql`
    insert into reservations
      (tenant_id, logement_id, ref, client_nom, client_email, langue, voyageurs,
       debut, fin, statut, montant_centimes, source)
    values
      (${tenantId}, ${logementId}, ${`I18N-VOY-${SUFFIX}`}, 'Voyageur Arabe',
       ${`voyageur-ar-${SUFFIX}@example.test`}, 'ar', 2, '2027-05-10',
       '2027-05-14', 'confirmee', 40000, 'direct')
    returning id
  `) as [{ id: string }];
  voyageurReservationId = resaVoyageur.id;

  if (SECRET) {
    guideToken = creerLienGuide(SECRET, {
      tenantId,
      logementId,
      reservationId: resaGuide.id,
    });
    voyageurToken = creerTokenVoyageur({
      tenantId,
      logementId,
      reservationId: voyageurReservationId,
    });
  }
});

test.afterAll(async () => {
  if (!sql) return;
  await sql`delete from tenants where slug = ${SLUG}`;
  await sql.end();
  sql = null;
});

test("reservation en allemand : devis, demande et confirmation localises", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const email = `reservation-de-${SUFFIX}@example.test`;

  await page.goto(`/reserver?tenant=${SLUG}&logement=${logementId}&lang=de`);
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(
    page.getByRole("heading", { name: "Buchen Sie Ihren Aufenthalt" }),
  ).toBeVisible();

  await page.locator('input[name="debut"]').first().fill(DEBUT);
  await page.locator('input[name="fin"]').first().fill(FIN);
  await page.locator('input[name="voyageurs"]').first().fill("2");
  await page.getByRole("button", { name: "Preis berechnen" }).click();

  await expect(
    page.getByRole("heading", { name: "2. Ihre Angaben" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  await page.fill('input[name="nom"]', "Hans Müller");
  await page.fill('input[name="email"]', email);
  await page.getByRole("button", { name: "Anfrage senden" }).click();

  await expect(page).toHaveURL(/[?&]ok=DIR-/);
  const params = new URL(page.url()).searchParams;
  const ref = params.get("ok") ?? "";
  expect(params.get("lang")).toBe("de");

  await expect(
    page.getByRole("heading", { name: "Anfrage erfasst" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Meinen Aufenthaltsbereich öffnen" }),
  ).toBeVisible();

  const [reservation] = (await sql!`
    select ref, langue, statut from reservations
    where tenant_id = ${tenantId} and client_email = ${email}
  `) as [{ ref: string; langue: string; statut: string }?];
  expect(reservation?.ref).toBe(ref);
  expect(reservation?.langue).toBe("de");
  expect(reservation?.statut).not.toBe("confirmee");
});

test("guide en japonais : adresses, message a l'hote et confirmation", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    !SECRET || !guideToken,
    "BETTER_AUTH_SECRET absent : lien guide non signable.",
  );
  test.setTimeout(90_000);
  await context.addCookies([
    {
      name: "lcd_langue",
      value: "ja",
      url: baseURL ?? "http://127.0.0.1:4173",
    },
  ]);

  const reponse = await page.goto(
    `/guide/${encodeURIComponent(guideToken)}?lang=ja`,
  );
  expect(reponse?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  const titreGuide = page.getByRole("heading", { level: 1 });
  await expect(titreGuide).toContainText("ガイド");
  await expect(titreGuide).toContainText(LOGEMENT_NOM);
  await expect(
    page.getByRole("heading", { name: "おすすめスポット" }),
  ).toBeVisible();
  await expect(page.getByText(LIEU_GUIDE)).toBeVisible();

  await page.fill(
    'textarea[name="messageHote"]',
    "Wi-Fi のパスワードを教えてください。",
  );
  await page.getByRole("button", { name: "送信", exact: true }).click();

  await expect(page).toHaveURL(/[?&]message=ok/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(
    page.getByText("ホストにメッセージを送信しました。"),
  ).toBeVisible();
});

test("espace voyageur en arabe : page RTL et signalement d'incident localise", async ({
  page,
}) => {
  test.skip(
    !SECRET || !voyageurToken,
    "BETTER_AUTH_SECRET absent : jeton voyageur non signable.",
  );
  test.setTimeout(90_000);
  const message = "المصباح في الحمام لا يعمل منذ وصولنا.";

  await page.goto(`/voyageur?t=${encodeURIComponent(voyageurToken)}&lang=ar`);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByRole("heading", { level: 1, name: "إقامتك" }),
  ).toBeVisible();
  await expect(
    page
      .locator("#incident")
      .getByRole("heading", { name: "الإبلاغ عن عطل" }),
  ).toBeVisible();

  const formulaire = page.locator("#formulaire-incident");
  await formulaire.locator('textarea[name="message"]').fill(message);
  await formulaire
    .getByRole("button", { name: "إرسال", exact: true })
    .click();

  await expect(page).toHaveURL(/[?&]incident=ok/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByText("تم إرسال البلاغ. تم إبلاغ المضيف."),
  ).toBeVisible();

  const [incident] = (await sql!`
    select message from incidents
    where tenant_id = ${tenantId} and reservation_id = ${voyageurReservationId}
  `) as [{ message: string }?];
  expect(incident?.message).toBe(message);
});

test("e-mail d'avis en portugais : le cron J+7 envoie le rappel localise", async ({
  request,
}) => {
  test.skip(!CRON_SECRET, "CRON_SECRET absent.");
  test.setTimeout(90_000);
  const mailpit = await fetch(`${MAILPIT}/api/v1/info`)
    .then((reponse) => reponse.ok)
    .catch(() => false);
  test.skip(!mailpit, "Mailpit n'est pas disponible en local.");

  const email = `avis-pt-${SUFFIX}@example.test`;
  const [resa] = (await sql!`
    insert into reservations
      (tenant_id, logement_id, ref, client_nom, client_email, langue, voyageurs,
       debut, fin, statut, montant_centimes, source)
    values
      (${tenantId}, ${logementId}, ${`I18N-PT-${SUFFIX}`}, 'Hóspede Português',
       ${email}, 'pt', 2, ${jourParis(-10)}, ${jourParis(-7)}, 'confirmee',
       40000, 'direct')
    returning id
  `) as [{ id: string }];
  await sql!`
    insert into avis_voyageur (tenant_id, logement_id, reservation_id, ref, statut)
    values (${tenantId}, ${logementId}, ${resa.id}, ${`invite-pt-${SUFFIX}`}, 'invite')
  `;

  const reponse = await request.post("/api/cron/demandes-avis", {
    headers: {
      authorization: `Bearer ${CRON_SECRET}`,
      "content-type": "application/json",
    },
    data: {},
  });
  expect(reponse.status()).toBe(200);
  const corps = (await reponse.json()) as {
    ok: boolean;
    rappelsEnvoyes: number;
  };
  expect(corps.ok).toBe(true);

  const [invitation] = (await sql!`
    select rappel_envoye_le from avis_voyageur where reservation_id = ${resa.id}
  `) as [{ rappel_envoye_le: Date | string | null }?];
  expect(invitation?.rappel_envoye_le).not.toBeNull();

  let message: { ID: string } | undefined;
  for (let essai = 0; essai < 30 && !message; essai += 1) {
    const liste = (await fetch(`${MAILPIT}/api/v1/messages?limit=100`).then(
      (r) => r.json(),
    )) as { messages?: { ID: string; To?: { Address?: string }[] }[] };
    message = liste.messages?.find((candidat) =>
      candidat.To?.some(
        (destinataire) => destinataire.Address?.toLowerCase() === email,
      ),
    );
    if (!message) {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  expect(message, "rappel d'avis recu dans Mailpit").toBeTruthy();

  const detail = (await fetch(`${MAILPIT}/api/v1/message/${message!.ID}`).then(
    (r) => r.json(),
  )) as { Subject?: string; Text?: string; HTML?: string };
  expect(detail.Subject).toBe("A sua estadia: uma opinião ajuda-nos muito");
  const contenu = `${detail.Text ?? ""}\n${detail.HTML ?? ""}`;
  expect(contenu).toContain("/avis/");
  expect(contenu).toContain("lang=pt");
  expect(contenu).toContain("Olá");
});
