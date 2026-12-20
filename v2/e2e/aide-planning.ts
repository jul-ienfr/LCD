import { expect, type Page } from "@playwright/test";

/**
 * Choisit un logement dans le filtre `select[name="logement"]` puis clique
 * « Afficher » en attendant la navigation client SvelteKit.
 *
 * Sans cette attente, Playwright peut saisir dans le formulaire de l'ancien
 * logement pendant que la page du nouveau se charge (la navigation client ne
 * déclenche pas de rechargement de document que Playwright attendrait).
 *
 * Par défaut, vérifie aussi que le formulaire de création de réservation
 * (`/hote/planning`) affiche bien le logement choisi. Passer
 * `{ formulaireReservation: false }` sur les autres pages (`/hote/prix`).
 */
export async function afficherLogement(
  page: Page,
  nom: string,
  options: { formulaireReservation?: boolean } = {},
): Promise<string> {
  const filtre = page.locator('select[name="logement"]');
  await filtre.selectOption({ label: nom });
  const logementId = await filtre.inputValue();
  await Promise.all([
    page.waitForURL((url) => url.searchParams.get("logement") === logementId),
    page.getByRole("button", { name: "Afficher" }).click(),
  ]);
  if (options.formulaireReservation !== false) {
    await expect(
      page.locator('form[action^="?/creer"] select[name="logementId"]'),
    ).toHaveValue(logementId);
  }
  return logementId;
}
