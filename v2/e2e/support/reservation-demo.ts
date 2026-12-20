import { AxeBuilder } from "@axe-core/playwright";
import { expect, type BrowserContext, type Page } from "@playwright/test";
import postgres from "postgres";

/**
 * Support commun aux parcours e2e du tunnel de réservation (T044, T088).
 *
 * Le tunnel voyageur tourne sur un logement neuf, publié et tarifé, créé par le
 * test lui-même : les logements de vitrine de la démonstration se remplissent au
 * fil des exécutions (chaque demande y bloque ses dates pour toujours, car
 * l'anti-chevauchement ne regarde pas le statut), et la suite complète finissait
 * par ne plus trouver un seul créneau de trois nuits libre. Le logement de test
 * est supprimé à la fin du fichier par `purgerLogementsDeTunnel()`.
 */

export const SLUG = "lcd";

/** Bruit réseau toléré (icônes, manifeste, client Vite) : jamais un bug produit. */
export const BRUIT =
  /favicon|manifest|apple-touch|\.svg|\.png|\.ico|vite|websocket|hmr/i;

/** Rareté ou urgence inventées : interdites dans le parcours voyageur (T087). */
export const PRESSION =
  /derni[èe]res? places?|plus que \d|offre limit|d[ée]p[êe]chez|il reste \d|derni[èe]re chance/i;

/** Consentement déjà refusé : ni bandeau, ni trace, aucune action recouverte. */
export const COOKIE_REFUS = {
  name: "lcd_consentement",
  value: "v1.m0.p0",
  domain: "127.0.0.1",
  path: "/",
};

/** Collecte les erreurs console et les exceptions JS de la page. */
export function surveillerConsole(page: Page): string[] {
  const erreurs: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      erreurs.push(`${message.text()} @ ${message.location().url}`);
    }
  });
  page.on("pageerror", (erreur) => erreurs.push(`exception: ${erreur.message}`));
  return erreurs;
}

/** Violation axe réduite à ce qui doit faire échouer le parcours. */
export interface ViolationAxe {
  id: string;
  impact: string | null | undefined;
  cible: string;
}

/**
 * Analyse WCAG 2.2 AA de la page courante (contrastes compris : c'est le critère
 * qui protège la lisibilité des encarts et de la barre d'action).
 *
 * axe s'exécute dans la page : sans JavaScript il n'y a rien à analyser, le
 * projet `sans-js` passe donc `actif = false` (le rendu, lui, reste vérifié).
 */
export async function analyserAccessibilite(
  page: Page,
  actif = true,
): Promise<ViolationAxe[]> {
  if (!actif) return [];
  const analyse = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return analyse.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    cible: violation.nodes[0]?.target.join(" ") ?? "",
  }));
}

/** Ne bloquent que les violations graves ou critiques (dont `color-contrast`). */
export function violationsGraves(violations: ViolationAxe[]): ViolationAxe[] {
  return violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical",
  );
}

/**
 * Échecs tolérés : le bruit réseau, et les 400 du tunnel.
 *
 * Un 400 sur `/reserver` est une réponse applicative voulue : le serveur
 * réaffiche le formulaire avec ses erreurs (saisie invalide, dates déjà
 * prises). Une panne réelle se voit en 500 ou en exception JS, jamais masquée
 * ici.
 */
export function erreursUtiles(erreurs: string[]): string[] {
  return erreurs.filter(
    (erreur) => !BRUIT.test(erreur) && !/status of 400/.test(erreur),
  );
}

export async function refuserSuivi(context: BrowserContext): Promise<void> {
  await context.addCookies([COOKIE_REFUS]);
}

export interface SejourDemande {
  debut: string;
  fin: string;
  nom: string;
  /** Nom du logement publié choisi, tel qu'affiché dans le tunnel. */
  logement: string;
  /** Présente uniquement lorsque la demande a réellement été enregistrée. */
  reference?: string;
}

const JOUR = 24 * 60 * 60 * 1000;

/**
 * Fenêtre de trois nuits à partir d'un décalage en jours : les logements du
 * test portent des tarifs contigus sur ~150 jours, si bien que la fenêtre
 * choisie est toujours tarifée.
 */
function troisNuits(decalage: number): { debut: string; fin: string } {
  const debut = new Date(Date.now() + decalage * JOUR).toISOString().slice(0, 10);
  const fin = new Date(Date.now() + (decalage + 3) * JOUR)
    .toISOString()
    .slice(0, 10);
  return { debut, fin };
}

let sql: ReturnType<typeof postgres> | null = null;
const logementsDeTest: string[] = [];

function baseDeDonnees(): ReturnType<typeof postgres> {
  if (!sql) {
    const url =
      process.env.MIGRATION_DATABASE_URL ??
      process.env.DATABASE_URL ??
      "postgres://lcd:lcd@127.0.0.1:5432/lcd";
    sql = postgres(url, { max: 1, prepare: false });
  }
  return sql;
}

export interface LogementDeTunnel {
  id: string;
  nom: string;
  debut: string;
  fin: string;
}

/**
 * Logement neuf, publié et tarifé, propre au test.
 *
 * Les trois logements de vitrine de la démonstration portent les demandes de
 * toutes les exécutions passées : l'anti-chevauchement bloquant les dates quel
 * que soit le statut, ils finissaient par ne plus offrir un seul créneau. Le
 * test provisionne donc son logement (actif, copropriété vérifiée, publié,
 * tarifs contigus sur ~150 jours) et le supprime à la fin du fichier.
 */
export async function creerLogementDeTunnel(): Promise<LogementDeTunnel> {
  const bd = baseDeDonnees();
  const suffixe = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const [tenant] = (await bd`
    select id from tenants where slug = ${SLUG} limit 1
  `) as [{ id: string }?];
  if (!tenant) throw new Error("Tenant lcd absent : lancer db:seed.");

  const [logement] = (await bd`
    insert into logements
      (tenant_id, code, nom, adresse, publication, copro_verifiee,
       mode_reservation, capacite_max, enregistrement_obligatoire)
    values
      (${tenant.id}, ${`tunnel-e2e-${suffixe}`}, ${`Logement Tunnel E2E ${suffixe}`},
       '1 rue du Test, 17000 La Rochelle', 'publiee', true, 'demande', 4, false)
    returning id, nom
  `) as [{ id: string; nom: string }];

  // Tarifs contigus de J+25 à J+185 : la fenêtre du tunnel (J+30) reste
  // tarifée même si le fuseau du serveur de base décale la date d'un jour.
  await bd`
    insert into tarifs (tenant_id, logement_id, date, prix_centimes)
    select ${tenant.id}, ${logement.id}, jour::date, 15000
    from generate_series(current_date + 25, current_date + 185, interval '1 day') as jour
  `;
  logementsDeTest.push(logement.id);
  return { id: logement.id, nom: logement.nom, ...troisNuits(30) };
}

/** Supprime les logements créés par les tests du tunnel et leurs dépendances. */
export async function purgerLogementsDeTunnel(): Promise<void> {
  if (!sql) return;
  const ids = [...logementsDeTest];
  logementsDeTest.length = 0;
  try {
    for (const id of ids) {
      await sql`delete from reservations where logement_id = ${id}`;
      await sql`delete from messages_voyageur where logement_id = ${id}`;
      await sql`delete from tarifs where logement_id = ${id}`;
      await sql`delete from logements where id = ${id}`;
    }
  } catch (erreur) {
    // Un résidu de test ne doit pas transformer un fichier vert en échec : il
    // est signalé, la prochaine purge de recette s'en occupe.
    console.warn("Nettoyage des logements de tunnel incomplet :", erreur);
  } finally {
    await sql.end({ timeout: 5 });
    sql = null;
  }
}

/**
 * Parcours le tunnel voyageur sur un logement neuf du test : dates, prix
 * affiché, puis — si `envoyer` — dépôt de la demande.
 *
 * À son retour, la page est sur l'état « étape 2 » (prix et formulaire) ou sur
 * la confirmation d'envoi lorsque `envoyer` est vrai.
 */
export async function parcourirTunnel(
  page: Page,
  options: {
    envoyer?: boolean;
    nom?: string;
    email?: string;
    /** Contrôles à faire sur l'état « étape 2 », avant l'envoi. */
    avantEnvoi?: (page: Page) => Promise<void>;
    /** Remplace le clic d'envoi (barre mobile par exemple). */
    soumettre?: (page: Page) => Promise<void>;
  } = {},
): Promise<SejourDemande> {
  const nom = options.nom ?? "Camille Ergonomie";
  const email = options.email ?? "camille.ergonomie@example.test";
  const soumettre =
    options.soumettre ??
    ((cible: Page) =>
      cible.getByRole("button", { name: "Envoyer la demande" }).click());

  // Logement neuf du test : le tunnel n'emprunte plus les logements de vitrine
  // de la démonstration, saturés par les demandes des exécutions précédentes.
  const logementTest = await creerLogementDeTunnel();
  const { debut, fin } = logementTest;
  await page.goto(`/reserver?tenant=${SLUG}&logement=${logementTest.id}`);
  await page.locator('#etape-1 input[name="debut"]').fill(debut);
  await page.locator('#etape-1 input[name="fin"]').fill(fin);
  await page.locator('#etape-1 input[name="voyageurs"]').fill("2");
  await page.getByRole("button", { name: "Calculer le prix" }).click();
  await expect(page.locator("[data-resume-prix]")).toBeVisible();
  const logement = (await page.locator("#etape-1 h3").first().innerText()).trim();
  if (!options.envoyer) return { debut, fin, nom, logement };

  await options.avantEnvoi?.(page);
  await page.locator('input[name="nom"]').fill(nom);
  await page.locator('input[name="email"]').fill(email);
  await soumettre(page);
  await expect(
    page.getByRole("heading", { name: "Demande enregistrée" }),
  ).toBeVisible();
  const reference = (
    await page
      .locator("section")
      .filter({ hasText: "Demande enregistrée" })
      .locator("strong")
      .innerText()
  ).trim();
  return { debut, fin, nom, logement, reference };
}
