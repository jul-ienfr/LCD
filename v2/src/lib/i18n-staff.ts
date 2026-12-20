/**
 * Connexion staff et résolution de langue — façade du catalogue staff.
 */
import { LANGUES, type Langue } from "./i18n";
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export { LANGUES_STAFF } from "./langues-staff";

export type TraductionsConnexion = NonNullable<CatalogueStaff["connexion"]>;

export function traductionsConnexion(langue: string | null | undefined): TraductionsConnexion {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").connexion as TraductionsConnexion, catalogue.connexion) } as TraductionsConnexion;
}

export type TraductionsCompte = NonNullable<CatalogueStaff["compte"]>;

/** Écrans de compte : mot de passe oublié, réinitialisation, double authentification. */
export function traductionsCompte(langue: string | null | undefined): TraductionsCompte {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").compte as TraductionsCompte, catalogue.compte) } as TraductionsCompte;
}

export type TraductionsSupervision = NonNullable<CatalogueStaff["supervision"]>;

/** Tableau de bord de supervision plateforme. */
export function traductionsSupervision(langue: string | null | undefined): TraductionsSupervision {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").supervision as TraductionsSupervision, catalogue.supervision) } as TraductionsSupervision;
}

export type TraductionsApparence = NonNullable<CatalogueStaff["supervisionApparence"]>;

/** Écran de publication du thème (supervision / apparence). */
export function traductionsApparence(langue: string | null | undefined): TraductionsApparence {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").supervisionApparence as TraductionsApparence, catalogue.supervisionApparence) } as TraductionsApparence;
}

export type TraductionsModules = NonNullable<CatalogueStaff["supervisionModules"]>;

/** Écran de modules par espace (supervision). */
export function traductionsModules(langue: string | null | undefined): TraductionsModules {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").supervisionModules as TraductionsModules, catalogue.supervisionModules) } as TraductionsModules;
}

export type TraductionsVoirComme = NonNullable<CatalogueStaff["supervisionVoirComme"]>;

/** Écran « voir comme » (aperçu lecture seule par rôle). */
export function traductionsVoirComme(langue: string | null | undefined): TraductionsVoirComme {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").supervisionVoirComme as TraductionsVoirComme, catalogue.supervisionVoirComme) } as TraductionsVoirComme;
}

export type TraductionsApercu = NonNullable<CatalogueStaff["supervisionApercu"]>;

/** Aperçu des composants du thème (supervision). */
export function traductionsApercu(langue: string | null | undefined): TraductionsApercu {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").supervisionApercu as TraductionsApercu, catalogue.supervisionApercu) } as TraductionsApercu;
}

export type TraductionsMaintenance = NonNullable<CatalogueStaff["supervisionMaintenance"]>;

/** Écran de bascule du mode maintenance global. */
export function traductionsMaintenance(langue: string | null | undefined): TraductionsMaintenance {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").supervisionMaintenance as TraductionsMaintenance, catalogue.supervisionMaintenance) } as TraductionsMaintenance;
}

export type TraductionsJournaux = NonNullable<CatalogueStaff["supervisionJournaux"]>;

/** Écran des journaux applicatifs (supervision). */
export function traductionsJournaux(langue: string | null | undefined): TraductionsJournaux {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").supervisionJournaux as TraductionsJournaux, catalogue.supervisionJournaux) } as TraductionsJournaux;
}

export type TraductionsEspaces = NonNullable<CatalogueStaff["supervisionEspaces"]>;
export type TraductionsTache = NonNullable<CatalogueStaff["supervisionTache"]>;
export type TraductionsWhatsapp = NonNullable<CatalogueStaff["supervisionWhatsapp"]>;

function sectionStaff<T extends object>(langue: string | null | undefined, cle: string): T {
  const catalogue = catalogueStaff(langue ?? null) as Record<string, unknown>;
  const base = catalogueStaff("fr") as Record<string, unknown>;
  return { ...fusionnerSections(base[cle] as object, catalogue[cle]) } as T;
}

/** Écran de création/liste des espaces (supervision). */
export function traductionsEspaces(langue: string | null | undefined): TraductionsEspaces {
  return sectionStaff<TraductionsEspaces>(langue, "supervisionEspaces");
}

/** Journal d'exécution d'une tâche planifiée. */
export function traductionsTache(langue: string | null | undefined): TraductionsTache {
  return sectionStaff<TraductionsTache>(langue, "supervisionTache");
}

/** Écran WhatsApp par espace (supervision). */
export function traductionsWhatsapp(langue: string | null | undefined): TraductionsWhatsapp {
  return sectionStaff<TraductionsWhatsapp>(langue, "supervisionWhatsapp");
}

export type TraductionsAssistant = NonNullable<CatalogueStaff["supervisionAssistant"]>;

/** Configuration du routage LLM de l'assistant (supervision). */
export function traductionsAssistant(langue: string | null | undefined): TraductionsAssistant {
  return sectionStaff<TraductionsAssistant>(langue, "supervisionAssistant");
}

const CLES_NOM_MODULE: Record<string, string> = {
  distribution: "distributionNom",
  site_paiement: "sitePaiementNom",
  inbox: "inboxNom",
  pricing: "pricingNom",
  reporting: "reportingNom",
  api: "apiNom",
  integrations: "integrationsNom",
};

/**
 * Nom localisé d'un module fermé par l'administrateur (SC-011), ou `null` si
 * le drapeau est inconnu : l'appelant garde alors son propre repli.
 */
export function nomModuleStaff(
  langue: string | null | undefined,
  flag: string | null | undefined,
): string | null {
  if (!flag) return null;
  const cle = CLES_NOM_MODULE[flag];
  if (!cle) return null;
  const t = traductionsModules(langue) as Record<string, unknown>;
  const valeur = t[cle];
  return typeof valeur === "string" ? valeur : null;
}

export type TraductionsFournisseurs = NonNullable<CatalogueStaff["supervisionFournisseurs"]>;

/** Registre et affectation des fournisseurs channel manager (supervision). */
export function traductionsFournisseurs(langue: string | null | undefined): TraductionsFournisseurs {
  return sectionStaff<TraductionsFournisseurs>(langue, "supervisionFournisseurs");
}

export type TraductionsLectureSeule = NonNullable<CatalogueStaff["lectureSeule"]>;

/** Page affichée quand une écriture est tentée pendant un aperçu en lecture seule. */
export function traductionsLectureSeule(langue: string | null | undefined): TraductionsLectureSeule {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr").lectureSeule as TraductionsLectureSeule, catalogue.lectureSeule) } as TraductionsLectureSeule;
}

/**
 * Résout une langue vers les cinq dictionnaires historiques encore attendus
 * par certains `Record<Langue, …>` : un code hors de ces cinq replie sur fr.
 */
export function resoudreLangue(valeur: string | null | undefined): Langue {
  return valeur && (LANGUES as readonly string[]).includes(valeur)
    ? (valeur as Langue)
    : "fr";
}
