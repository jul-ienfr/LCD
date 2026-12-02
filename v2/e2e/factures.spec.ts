import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

async function connexion(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);
}

test("facture : fiscalité auto, Factur-X, compta et export CSV", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const suffix = Date.now();
  const code = `fac-e2e-${suffix}`;
  const nom = `Facturation E2E ${suffix}`;
  const refResa = `resa-fac-${suffix}`;
  const numeroAuto = `FAC-2026-${suffix}`;
  const numeroManuel = `FAC-2026-M-${suffix}`;

  await connexion(page);

  // 1. Logement de test.
  await page.goto("/hote/logements");
  await page.fill('input[name="code"]', code);
  await page.fill('input[name="nom"]', nom);
  await page.getByRole("button", { name: "Créer le logement" }).click();
  await expect(page.getByText(`Logement « ${code} » créé.`)).toBeVisible();

  // 2. Paramètres fiscaux du tenant.
  await page.goto("/hote/compta/parametres");
  await page.fill('input[name="tauxTva"]', "10");
  await page.fill('input[name="taxeNuitEuros"]', "1.50");
  await page.fill('input[name="plafondEuros"]', "4.20");
  await page.fill('input[name="prefixeFacture"]', "FAC");
  await page.fill(
    'textarea[name="mentionsLegales"]',
    "TVA acquittée sur les encaissements.",
  );
  await page.getByRole("button", { name: "Enregistrer les paramètres" }).click();
  await expect(
    page.getByText("Paramètres fiscaux enregistrés."),
  ).toBeVisible();

  // 3. Réservation de 3 nuits pour 2 voyageurs.
  await page.goto("/hote/planning?mois=2026-11");
  await page.selectOption('select[name="logement"]', { label: nom });
  await page.getByRole("button", { name: "Afficher" }).click();
  await page.fill('input[name="ref"]', refResa);
  await page.fill('input[name="clientNom"]', "Client Facture E2E");
  await page.fill('input[name="voyageurs"]', "2");
  await page.fill('input[name="debut"]', "2026-11-10");
  await page.fill('input[name="fin"]', "2026-11-13");
  await page.fill('input[name="montantEuros"]', "360");
  await page.getByRole("button", { name: "Créer la réservation" }).click();
  await expect(page.getByText(`Réservation ${refResa} créée`)).toBeVisible();

  // 4. Facture liée, TVA et taxe laissées vides : calcul automatique.
  await page.goto("/hote/factures?mois=2026-11");
  await page.fill('input[name="numero"]', numeroAuto);
  const valeurResa = await page
    .locator('select[name="reservationId"] option')
    .filter({ hasText: refResa })
    .getAttribute("value");
  await page.selectOption('select[name="reservationId"]', valeurResa ?? "");
  await page.fill('input[name="dateEmission"]', "2026-11-20");
  await page.getByRole("button", { name: "Créer la facture" }).click();

  await expect(page).toHaveURL(/\/hote\/factures\/[0-9a-f-]+$/);
  await expect(page.getByText(numeroAuto).first()).toBeVisible();
  await expect(page.getByText("405,00 €").first()).toBeVisible();

  const factureId = page.url().split("/").pop() ?? "";
  const xml = await page.request.get(`/api/factures/${factureId}/factur-x`);
  expect(xml.status()).toBe(200);
  expect(xml.headers()["content-type"]).toContain("application/xml");
  const contenuXml = await xml.text();
  expect(contenuXml).toContain(`<ram:ID>${numeroAuto}</ram:ID>`);
  expect(contenuXml).toContain(
    "<ram:GrandTotalAmount>405.00</ram:GrandTotalAmount>",
  );
  expect(contenuXml).toContain("<ram:Reason>Taxe de séjour</ram:Reason>");
  expect(contenuXml).toContain(
    "<ram:RateApplicablePercent>10.00</ram:RateApplicablePercent>",
  );
  expect(contenuXml).toContain("TVA acquittée sur les encaissements.");

  const pdf = await page.request.get(`/api/factures/${factureId}/pdf`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  const pdfBytes = await pdf.body();
  expect(pdfBytes.subarray(0, 4).toString()).toBe("%PDF");
  const { PDFDocument } = await import("pdf-lib");
  const documentPdf = await PDFDocument.load(pdfBytes);
  expect(documentPdf.getTitle()).toContain(numeroAuto);

  // 5. Statut émis puis deux paiements (partiel, puis solde).
  await page.getByRole("button", { name: "Marquer émise" }).click();
  await expect(page.getByText("Émise").first()).toBeVisible();

  await page.fill('input[name="montantEuros"]', "200");
  await page.fill('input[name="datePaiement"]', "2026-11-22");
  await page.fill('input[name="reference"]', "VIR-E2E");
  await page.getByRole("button", { name: "Enregistrer le paiement" }).click();
  await expect(
    page.getByText("200,00 € encaissés", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Déjà payé")).toBeVisible();
  await expect(page.getByText("205,00 €").first()).toBeVisible();

  await page.fill('input[name="montantEuros"]', "205");
  await page.fill('input[name="datePaiement"]', "2026-11-23");
  await page.selectOption('select[name="mode"]', "cb");
  await page.getByRole("button", { name: "Enregistrer le paiement" }).click();
  await expect(page.getByText("Facture soldée.")).toBeVisible();
  await expect(page.getByText("Payée").first()).toBeVisible();

  // 6. Lien client public, sans compte et sans JavaScript, à 320 px.
  const lienClient = await page
    .locator('input[readonly][value*="/facture/"]')
    .inputValue();
  expect(lienClient).toContain("/facture/");
  const publicContext = await page.context().browser()?.newContext({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 800 },
  });
  if (!publicContext) throw new Error("Contexte navigateur indisponible.");
  const publicPage = await publicContext.newPage();
  await publicPage.goto(lienClient);
  await expect(publicPage.getByText(numeroAuto).first()).toBeVisible();
  await expect(publicPage.getByText("405,00 €").first()).toBeVisible();
  await expect(publicPage.getByText("Payée").first()).toBeVisible();
  await expect(publicPage.getByText("Client Facture E2E").first()).toBeVisible();
  await expect(publicPage.getByText("Payer en ligne")).toHaveCount(0);
  const lienPdfPublic = await publicPage
    .getByRole("link", { name: "Télécharger le PDF" })
    .getAttribute("href");
  expect(lienPdfPublic).toContain("/api/factures/");
  expect(lienPdfPublic).toContain("?t=");
  const pdfPublic = await publicPage.request.get(lienPdfPublic ?? "");
  expect(pdfPublic.status()).toBe(200);
  expect(pdfPublic.headers()["content-type"]).toContain("application/pdf");
  await publicContext.close();

  // 6b. Envoi par email si Mailpit est disponible en local.
  const mailpitDisponible = await fetch("http://127.0.0.1:8025/api/v1/info")
    .then((reponse) => reponse.ok)
    .catch(() => false);
  if (mailpitDisponible) {
    await page.fill('input[name="email"]', "client@example.com");
    await page.getByRole("button", { name: "Envoyer la facture" }).click();
    await expect(
      page.getByText("Facture envoyée à client@example.com."),
    ).toBeVisible({ timeout: 25_000 });
    const messages = await fetch(
      "http://127.0.0.1:8025/api/v1/messages?limit=20",
    ).then((reponse) => reponse.json() as Promise<{
      messages: { ID: string; Subject: string }[];
    }>);
    const message = messages.messages.find((m) =>
      m.Subject.includes(numeroAuto),
    );
    expect(message).toBeTruthy();
    const detail = await fetch(
      `http://127.0.0.1:8025/api/v1/message/${message?.ID}`,
    ).then((reponse) =>
      reponse.json() as Promise<{
        Attachments?: { FileName?: string }[];
      }>,
    );
    expect(
      detail.Attachments?.some((piece) =>
        piece.FileName?.includes(numeroAuto),
      ),
    ).toBe(true);
  }

  // 7. Surcharge manuelle de la TVA et de la taxe.
  await page.goto("/hote/factures?mois=2026-11");
  await page.fill('input[name="numero"]', numeroManuel);
  await page.fill('input[name="clientNom"]', "Client Manuel E2E");
  await page.fill('input[name="clientEmail"]', "relance@example.com");
  await page.fill('input[name="dateEmission"]', "2026-11-21");
  await page.fill('input[name="designation"]', "Séjour manuel");
  await page.fill('input[name="quantite"]', "1");
  await page.fill('input[name="prixUnitaireEuros"]', "100");
  await page.fill('input[name="tvaEuros"]', "0");
  await page.fill('input[name="taxeEuros"]', "5");
  await page.getByRole("button", { name: "Créer la facture" }).click();
  await expect(page.getByText(numeroManuel).first()).toBeVisible();
  await expect(page.getByText("105,00 €").first()).toBeVisible();

  // 7b. Relance d'une facture émise non soldée.
  await page.getByRole("button", { name: "Marquer émise" }).click();
  await expect(page.getByText("Émise").first()).toBeVisible();
  await page.getByRole("button", { name: "Relancer par email" }).click();
  await expect(
    page.getByText("Relance envoyée à relance@example.com."),
  ).toBeVisible({ timeout: 25_000 });
  const messagesRelance = await fetch(
    "http://127.0.0.1:8025/api/v1/messages?limit=50",
  ).then((reponse) => reponse.json() as Promise<{
    messages: { Subject: string }[];
  }>);
  expect(
    messagesRelance.messages.some((message) =>
      message.Subject.includes(`Relance facture ${numeroManuel}`),
    ),
  ).toBe(true);

  // 7. Compta et exports.
  await page.goto("/hote/compta?mois=2026-11");
  await expect(page.getByText("TTC facturé").first()).toBeVisible();
  await expect(page.getByText("Encaissé").first()).toBeVisible();
  await expect(page.getByText("VIR-E2E").first()).toBeVisible();

  const csvFactures = await page.request.get(
    "/api/exports/factures?mois=2026-11",
  );
  expect(csvFactures.status()).toBe(200);
  expect(csvFactures.headers()["content-type"]).toContain("text/csv");
  const csv = await csvFactures.text();
  expect(csv).toContain(numeroAuto);
  expect(csv).toContain(numeroManuel);

  const csvPaiements = await page.request.get(
    "/api/exports/paiements?mois=2026-11",
  );
  expect(csvPaiements.status()).toBe(200);
  expect(csvPaiements.headers()["content-type"]).toContain("text/csv");
  const csvPaiementsTexte = await csvPaiements.text();
  expect(csvPaiementsTexte).toContain(numeroAuto);
  expect(csvPaiementsTexte).toContain("VIR-E2E");

  const csvReservations = await page.request.get(
    "/api/exports/reservations?mois=2026-11",
  );
  expect(csvReservations.status()).toBe(200);
  expect(csvReservations.headers()["content-type"]).toContain("text/csv");

  const zipFacturX = await page.request.get(
    "/api/exports/factur-x?mois=2026-11",
  );
  expect(zipFacturX.status()).toBe(200);
  expect(zipFacturX.headers()["content-type"]).toContain("application/zip");
  expect(
    Number(zipFacturX.headers()["x-factures"] ?? 0),
  ).toBeGreaterThanOrEqual(2);
  const zipBytes = await zipFacturX.body();
  expect(zipBytes.subarray(0, 2).toString()).toBe("PK");
  const zipTexte = zipBytes.toString("utf8");
  expect(zipTexte).toContain(`${numeroAuto}.xml`);
  expect(zipTexte).toContain(numeroAuto);
  expect(zipTexte).toContain(numeroManuel);
});

test("relances groupées : facture échue relancée une seule fois par jour", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const suffix = Date.now();
  const numero = `FAC-ECHUE-${suffix}`;
  const email = `echeance-${suffix}@example.com`;

  await connexion(page);
  await page.goto("/hote/factures?mois=2026-09");
  await page.fill('input[name="numero"]', numero);
  await page.fill('input[name="clientNom"]', "Client Échu E2E");
  await page.fill('input[name="clientEmail"]', email);
  await page.fill('input[name="dateEmission"]', "2026-09-01");
  await page.fill('input[name="echeance"]', "2026-09-30");
  await page.fill('input[name="designation"]', "Séjour échu");
  await page.fill('input[name="quantite"]', "1");
  await page.fill('input[name="prixUnitaireEuros"]', "120");
  await page.getByRole("button", { name: "Créer la facture" }).click();
  await expect(page.getByText(numero).first()).toBeVisible();
  await page.getByRole("button", { name: "Marquer émise" }).click();
  await expect(page.getByText("Émise").first()).toBeVisible();

  await page.goto("/hote/factures");
  await expect(
    page.getByText(/facture.*échue.*restent? à relancer/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Relancer les factures échues" })
    .click();
  await expect(
    page.getByText(/[1-9]\d* relance\(s\) envoyée\(s\)/),
  ).toBeVisible({ timeout: 30_000 });

  const messages = await fetch(
    "http://127.0.0.1:8025/api/v1/messages?limit=100",
  ).then((reponse) =>
    reponse.json() as Promise<{
      messages?: { Subject?: string; To?: { Address?: string }[] }[];
    }>,
  );
  expect(
    messages.messages?.some(
      (message) =>
        message.To?.some((to) => to.Address === email) &&
        message.Subject?.includes(`Relance facture ${numero}`),
    ),
  ).toBe(true);
});
