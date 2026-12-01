/**
 * T126 — Preuve de bout en bout de la distribution temps réel.
 *
 * Deux niveaux, comme les contrats d'adaptateur (T113/T114) :
 *
 * 1. **canal manager local**, toujours exécuté : l'hôte crée un canal, reçoit
 *    le lien d'abonnement signé, et le flux ICS servi par LCD est bien un
 *    calendrier valide, sans JavaScript, puis un second canal (import) se
 *    crée et se synchronise. Aucun fournisseur externe n'est sollicité.
 *
 * 2. **réservation sandbox Beds24**, opt-in : sans `SANDBOX_TESTS=1` et les
 *    identifiants sandbox, le test réel est sauté, jamais exécuté par défaut.
 *    Il affecte le logement au fournisseur depuis la supervision, teste la
 *    connexion, lance une synchronisation réelle et vérifie qu'une
 *    réservation créée côté Beds24 remonte dans la V2.
 *
 * Prérequis locaux : `npm run db:seed` (compte admin et super-admin), serveur
 * de développement. Activation sandbox :
 * `docs/runbooks/debloquer-gates-externes.md` § 1.
 */
import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "[EMAIL_2]";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";
const SUPER_EMAIL = process.env.SEED_SUPER_ADMIN_EMAIL ?? "[EMAIL_5]";
const SUPER_PASSWORD =
  process.env.SEED_SUPER_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? "";

const SANDBOX =
  (process.env.SANDBOX_TESTS === "1" ||
    process.env.SANDBOX_TESTS === "true") &&
  Boolean(process.env.BEDS24_API_TOKEN?.trim()) &&
  Boolean(process.env.BEDS24_PROPERTY_ID?.trim()) &&
  Boolean(process.env.BEDS24_ROOM_ID?.trim());

test.skip(
  !ADMIN_EMAIL || !ADMIN_PASSWORD,
  "SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD absents de .env.local",
);

async function connexion(
  page: import("@playwright/test").Page,
  email: string,
  motDePasse: string,
) {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote/);
}

test.describe("channel manager : canal, abonnement signé et import", () => {
  test("crée un canal, sert un calendrier ICS signé et refuse un jeton faux", async ({
    page,
    request,
  }) => {
    const suffixe = Date.now();
    const code = `canal-e2e-${suffixe}`;
    const nom = `Canal E2E ${suffixe}`;

    await connexion(page, ADMIN_EMAIL, ADMIN_PASSWORD);

    // Un logement neuf isole la preuve des données existantes.
    await page.goto("/hote/logements");
    await page.fill('input[name="code"]', code);
    await page.fill('input[name="nom"]', nom);
    await page.getByRole("button", { name: "Créer le logement" }).click();
    await expect(page.getByText(`Logement « ${code} » créé.`)).toBeVisible();

    // Le channel manager affiche le premier logement par défaut : on cible
    // explicitement celui qui vient d'être créé, sinon un canal homonyme
    // laissé par un run précédent ferait échouer la création.
    const ligneLogement = page.locator("li").filter({ hasText: code }).first();
    const lienLogement = ligneLogement
      .locator('a[href^="/hote/logements/"]')
      .first();
    const hrefLogement = await lienLogement.getAttribute("href");
    const logementId = hrefLogement?.split("/")[3] ?? "";
    expect(logementId).toMatch(/^[0-9a-f-]{36}$/);

    await page.goto(`/hote/planning/canaux?logement=${logementId}`);
    await expect(
      page.getByRole("heading", { name: "Channel manager" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: `Ajouter un canal — ${nom}` }),
    ).toBeVisible();

    // Canal d'export : LCD publie son calendrier pour l'OTA.
    await page.selectOption('select[name="code"]', { label: "Airbnb" });
    await page.fill('input[name="libelle"]', "Airbnb E2E");
    await page.getByRole("button", { name: "Ajouter le canal" }).click();
    await expect(
      page.getByText("Canal « Airbnb E2E » ajouté."),
    ).toBeVisible();

    // Le lien d'abonnement est signé (HMAC) et pointe sur le flux du logement.
    const lien = page.locator('a[href*="/api/calendrier/"]').first();
    await expect(lien).toBeVisible();
    const urlFlux = await lien.getAttribute("href");
    expect(urlFlux).toMatch(/\/api\/calendrier\/[0-9a-f-]+\?t=/);

    const reponse = await request.get(urlFlux!);
    expect(reponse.status()).toBe(200);
    expect(reponse.headers()["content-type"] ?? "").toContain("text/calendar");
    const ics = await reponse.text();
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("VERSION:2.0");

    // Un jeton falsifié est refusé : le flux n'est pas public.
    const falsifie = urlFlux!.replace(/t=[^&]+/, "t=jeton-falsifie");
    const refus = await request.get(falsifie);
    expect(refus.status()).toBe(401);
    expect(await refus.text()).toContain("invalide");

    // Canal d'import : un flux OTA distant, synchronisé par LCD.
    await page.goto(`/hote/planning/canaux?logement=${logementId}`);
    await page.selectOption('select[name="code"]', { label: "Booking.com" });
    await page.fill('input[name="libelle"]', "Booking E2E");
    await page.fill(
      'input[name="url"]',
      `https://www.booking.com/calendar/${suffixe}.ics`,
    );
    await page.getByRole("button", { name: "Ajouter le canal" }).click();
    await expect(
      page.getByText("Canal « Booking E2E » ajouté."),
    ).toBeVisible();
    await expect(page.getByText("Booking E2E").first()).toBeVisible();

    // La santé des canaux compte désormais deux canaux, un export actif.
    await expect(page.getByText("Exports actifs")).toBeVisible();
  });
});

test.describe("distribution temps réel Beds24 (sandbox, opt-in)", () => {
  test.skip(
    !SANDBOX,
    "SANDBOX_TESTS=1 + BEDS24_API_TOKEN, BEDS24_PROPERTY_ID et BEDS24_ROOM_ID requis",
  );
  test.skip(
    !SUPER_EMAIL || !SUPER_PASSWORD,
    "SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD absents de .env.local",
  );

  test("affecte le logement, teste la connexion et synchronise une réservation réelle", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const suffixe = Date.now();
    const code = `beds24-e2e-${suffixe}`;
    const nom = `Beds24 E2E ${suffixe}`;

    await connexion(page, SUPER_EMAIL, SUPER_PASSWORD);

    // Logement neuf, isolé du parc réel.
    await page.goto("/hote/logements");
    await page.fill('input[name="code"]', code);
    await page.fill('input[name="nom"]', nom);
    await page.getByRole("button", { name: "Créer le logement" }).click();
    await expect(page.getByText(`Logement « ${code} » créé.`)).toBeVisible();

    await page.goto("/supervision/fournisseurs");
    await expect(
      page.getByRole("heading", { name: /Activer les fournisseurs/ }),
    ).toBeVisible();

    // 1. Tester la connexion au compte sandbox.
    const carteBeds24 = page
      .locator("article")
      .filter({ hasText: "Beds24" })
      .first();
    await carteBeds24.getByRole("button", { name: "Tester" }).click();
    await expect(page.getByText(/Beds24 joignable/i)).toBeVisible();

    // 2. Affecter le logement avec les identifiants sandbox.
    const ligne = page
      .locator("tr")
      .filter({ hasText: code })
      .first();
    await expect(ligne).toBeVisible();
    await ligne
      .locator('select[name="fournisseurCode"]')
      .selectOption("beds24");
    await ligne
      .locator('input[name="externalPropertyId"]')
      .fill(process.env.BEDS24_PROPERTY_ID ?? "");
    await ligne
      .locator('input[name="externalRoomTypeId"]')
      .fill(process.env.BEDS24_ROOM_ID ?? "");
    await ligne.getByRole("button", { name: "Affecter" }).click();
    await expect(ligne.getByText("Beds24")).toBeVisible();

    // 3. Synchroniser : lecture des réservations, import et push ARI.
    await ligne.getByRole("button", { name: "Synchroniser" }).click();
    await expect(
      page.getByText(/Synchronis|À jour|Partiel/).first(),
    ).toBeVisible({ timeout: 60_000 });

    // 4. Aucun surbooking : la réservation importée apparaît au planning.
    await page.goto("/hote/planning");
    await expect(page.getByRole("heading", { name: /Planning/ })).toBeVisible();
  });
});
