/**
 * Parcours Wi-Fi voyageur, de bout en bout :
 *
 *   admin → logement avec SSID/clé → séjour → lien signé → page voyageur
 *   → QR chargé → profil iPhone téléchargeable avec le bon réseau.
 *
 * Le test crée ses propres données (code et référence uniques) et ne dépend
 * d'aucun jeu de démonstration.
 */
import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

function jour(offset: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

test("Wi-Fi voyageur : QR, lien iPhone et profil", async ({ page }) => {
  test.setTimeout(90_000);
  const suffixe = Date.now().toString().slice(-8);
  const code = `e2e-wifi-${suffixe}`;
  const nom = `Logement Wi-Fi ${suffixe}`;
  const ref = `E2E-WIFI-${suffixe}`;
  const ssid = `LCD-E2E-${suffixe}`;
  const cle = `Cle-E2E-${suffixe}`;
  const debut = jour(2);
  const fin = jour(5);

  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  // 1. Logement avec Wi-Fi.
  await page.goto("/hote/logements");
  await page.fill('input[name="code"]', code);
  await page.fill('input[name="nom"]', nom);
  await page.getByRole("button", { name: "Créer le logement" }).click();
  await expect(page.getByText(`Logement « ${code} » créé.`)).toBeVisible();

  await page.goto("/hote/planning");
  const choix = page.locator('form[action^="?/creer"] select[name="logementId"]');
  await choix.selectOption({ label: `${nom} (${code})` });
  const logementId = await choix.inputValue();
  await page.fill('form[action^="?/creer"] input[name="ref"]', ref);
  await page.fill('form[action^="?/creer"] input[name="clientNom"]', "Client E2E");
  await page.fill('form[action^="?/creer"] input[name="debut"]', debut);
  await page.fill('form[action^="?/creer"] input[name="fin"]', fin);
  await page.fill('form[action^="?/creer"] input[name="montantEuros"]', "420");
  await page.click('form[action^="?/creer"] button[type="submit"]');
  await expect(page.getByText(ref).first()).toBeVisible();

  await page.goto(`/hote/logements/${logementId}`);
  await page.fill('input[name="wifiSsid"]', ssid);
  await page.fill('input[name="wifiPassword"]', cle);
  await page.getByRole("button", { name: "Enregistrer le guide" }).click();
  await expect(page.getByText("Guide du logement enregistré.")).toBeVisible();

  // 2. Lien voyageur signé, depuis le planning du mois du séjour.
  const mois = debut.slice(0, 7);
  await page.goto(`/hote/planning?mois=${mois}&logement=${logementId}`);
  const lienVoyageur = page.getByRole("link", { name: "Lien voyageur" }).first();
  await expect(lienVoyageur).toBeVisible();
  const href = await lienVoyageur.getAttribute("href");
  expect(href).toContain("/voyageur?t=");
  await page.goto(href!);

  // 3. La page voyageur porte le réseau, le QR et le profil iPhone.
  await expect(page.getByText("Ajouter le Wi-Fi à mon téléphone")).toBeVisible();
  await expect(page.getByText(ssid).first()).toBeVisible();
  const qr = page.locator('img[alt^="QR code Wi-Fi"]');
  await expect(qr).toBeVisible();
  await expect
    .poll(async () => qr.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);

  const profil = page.locator('a[href*="/api/wifi/"][href*="/profil"]');
  const profilHref = await profil.getAttribute("href");
  expect(profilHref).toContain(`/api/wifi/${logementId}/profil`);
  const reponse = await page.request.get(new URL(profilHref!, page.url()).toString());
  expect(reponse.status()).toBe(200);
  expect(reponse.headers()["content-type"]).toContain("application/x-apple-aspen-config");
  const contenu = await reponse.text();
  expect(contenu).toContain(`<string>${ssid}</string>`);
  expect(contenu).toContain(`<string>${cle}</string>`);
});
