import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

function factureFournisseurXml(numero: string, dateIso: string): string {
  const [annee, mois, jour] = dateIso.split("-");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID>urn:cen.eu:en16931:2017</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${numero}</ram:ID>
    <ram:TypeCode>380</ram:TypeCode>
    <ram:IssueDateTime>
      <udt:DateTimeString format="102">${annee}${mois}${jour}</udt:DateTimeString>
    </ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty>
        <ram:Name>Fournisseur E2E</ram:Name>
      </ram:SellerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:TaxBasisTotalAmount>100.00</ram:TaxBasisTotalAmount>
      <ram:TaxTotalAmount currencyID="EUR">20.00</ram:TaxTotalAmount>
      <ram:GrandTotalAmount>120.00</ram:GrandTotalAmount>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
`;
}

test("conformité 2026 : enregistrement STR, facturation électronique interne, import entrant et export d'activité", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const suffixe = Date.now();
  const code = `conf-${suffixe}`;
  const nomLogement = `Conformite E2E ${suffixe}`;
  const numeroEnregistrement = "06088202600012";
  const numeroFacture = `E2E-${suffixe}`;
  const libelleDepense = `Fournisseur E2E ${suffixe}`;
  const numeroEntrante = `FOUR-${suffixe}`;
  const dateJour = new Date().toISOString().slice(0, 10);
  const mois = dateJour.slice(0, 7);

  // 1. Connexion staff.
  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  // 2. Créer un logement neuf.
  await page.goto("/hote/logements");
  const formCreation = page.locator('form[action="?/creer"]');
  await formCreation.locator('input[name="code"]').fill(code);
  await formCreation.locator('input[name="nom"]').fill(nomLogement);
  await formCreation.getByRole("button", { name: "Créer le logement" }).click();
  await expect(page.getByText(`Logement « ${code} » créé.`)).toBeVisible();
  const lienFiche = page
    .locator("li")
    .filter({ hasText: nomLogement })
    .locator('a[href^="/hote/logements/"]:not([href*="/calendrier"])')
    .first();
  const hrefFiche = await lienFiche.getAttribute("href");
  const logementId = hrefFiche?.match(/\/hote\/logements\/([^/]+)/)?.[1];
  expect(logementId).toBeTruthy();
  if (!logementId) throw new Error("Identifiant du logement créé introuvable.");

  // 3. Commune à enregistrement obligatoire, sans numéro : la fiche accepte
  //    le brouillon, mais la publication est bloquée avec motif traduit.
  await page.goto(`/hote/logements/${logementId}`);
  const formEnr = page.locator('form[action="?/enregistrement"]');
  await formEnr.locator('input[name="enregistrementObligatoire"]').check();
  await formEnr.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Enregistrement du logement mis à jour.")).toBeVisible();

  await page.goto(`/hote/annonce?logement=${logementId}`);
  const formCopro = page.locator('form[action="?/copro"]');
  await formCopro.locator('input[name="coproVerifiee"]').check();
  await formCopro.getByRole("button", { name: "Enregistrer la vérification" }).click();
  await expect(page.getByText("Vérification copropriété enregistrée.")).toBeVisible();
  await expect(
    page.getByText(
      "Publication refusée : renseignez le numéro d’enregistrement du logement (commune à enregistrement obligatoire).",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Publier le logement" }),
  ).toBeDisabled();

  // 4. Saisie invalide : motif affiché et saisie conservée.
  await page.goto(`/hote/logements/${logementId}`);
  const formEnr2 = page.locator('form[action="?/enregistrement"]');
  await formEnr2.locator('input[name="numeroEnregistrement"]').fill("x!");
  await formEnr2.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText(/Numéro invalide \(4 à 64 caractères/)).toBeVisible();
  await expect(
    formEnr2.locator('input[name="numeroEnregistrement"]'),
  ).toHaveValue("x!");

  // 5. Numéro valide : la publication devient possible.
  await formEnr2.locator('input[name="numeroEnregistrement"]').fill(numeroEnregistrement);
  await formEnr2.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Enregistrement du logement mis à jour.")).toBeVisible();

  await page.goto(`/hote/annonce?logement=${logementId}`);
  await page.getByRole("button", { name: "Publier le logement" }).click();
  await expect(page.getByRole("button", { name: "Dépublier le logement" })).toBeVisible();

  // 6. Facture : création, passage en émise, émission électronique intégrée.
  await page.goto("/hote/factures");
  const formFacture = page.locator('form[action="?/creer"]');
  await formFacture.locator('select[name="logementId"]').selectOption(logementId);
  await formFacture.locator('input[name="numero"]').fill(numeroFacture);
  await formFacture.locator('input[name="clientNom"]').fill("Client Conformite E2E");
  await formFacture.locator('input[name="designation"]').fill("Séjour test");
  await formFacture.locator('input[name="quantite"]').fill("1");
  await formFacture.locator('input[name="prixUnitaireEuros"]').fill("100");
  await formFacture.getByRole("button", { name: "Créer la facture" }).click();
  await page.goto(`/hote/factures?mois=${mois}`);
  await page.getByRole("link", { name: numeroFacture, exact: true }).click();
  await page.getByRole("button", { name: "Marquer émise" }).click();
  await expect(page.getByText("Statut mis à jour : Émise.")).toBeVisible();
  await page
    .getByRole("button", { name: "Émettre au format électronique" })
    .click();
  await expect(page.getByText("Facture émise au format factur-x.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Fichier électronique" }),
  ).toBeVisible();

  // 7. Dépense correspondante, import d'une facture fournisseur entrante et rapprochement.
  await page.goto("/hote/depenses");
  const formDepense = page.locator('form[action="?/creer"]');
  await formDepense.locator('input[name="dateDepense"]').fill(dateJour);
  await formDepense.locator('input[name="libelle"]').fill(libelleDepense);
  await formDepense.locator('input[name="montant"]').fill("120");
  await formDepense.locator('select[name="logementId"]').selectOption(logementId);
  await formDepense.getByRole("button", { name: "Enregistrer la dépense" }).click();
  await expect(page.getByText(libelleDepense).first()).toBeVisible();

  const cheminXml = test.info().outputPath("facture-fournisseur-e2e.xml");
  writeFileSync(cheminXml, factureFournisseurXml(numeroEntrante, dateJour), "utf8");
  await page.goto("/hote/factures/entrantes");
  await page.locator('input[name="fichier"]').setInputFiles(cheminXml);
  await page.locator('form[action="?/importer"] button[type="submit"]').click();
  await expect(page.getByText("Facture entrante importée.")).toBeVisible();
  const formRapprochement = page.locator('form[action="?/rapprocher"]').first();
  await expect(formRapprochement.locator('select[name="depenseId"]')).toBeVisible();
  await formRapprochement.getByRole("button", { name: "Rapprocher" }).click();
  await expect(page.getByText("Facture rapprochée.")).toBeVisible();

  // 8. Export mensuel d'activité : le logement porte son numéro d'enregistrement.
  const reponse = await page.request.get(`/api/exports/activite?mois=${mois}`);
  expect(reponse.status()).toBe(200);
  const csv = await reponse.text();
  expect(csv).toContain("numero_enregistrement");
  expect(csv).toContain(code);
  expect(csv).toContain(numeroEnregistrement);
});
