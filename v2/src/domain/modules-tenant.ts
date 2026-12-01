/**
 * Modules par tenant (spec 006, SC-011) — règles pures.
 *
 * Le super-admin active ou désactive un module pour un espace. Ce fichier
 * répond à une seule question, sans base ni HTTP : **ce chemin appartient-il à
 * un module désactivé ?** La décision de bloquer (page staff, API v1) est prise
 * par l'appelant ; ici on ne fait que la calculer, pour qu'elle soit testable.
 *
 * Deux règles de sûreté, parce qu'une désactivation ne doit jamais fermer un
 * espace par accident :
 *
 * 1. **Aucun flag posé = aucun module fermé.** Un espace dont `tenants.flags`
 *    est `NULL` (tous les espaces existants à la livraison) garde l'accès
 *    complet : seuls des flags explicitement écrits ferment quelque chose.
 * 2. **Un chemin non rattaché à un module reste ouvert** (tableau de bord,
 *    réglages, sécurité, support, supervision). La liste ci-dessous est
 *    volontairement courte et explicite : chaque entrée est un choix, pas une
 *    heuristique sur le préfixe.
 */

/**
 * Les modules d'un espace. Le référentiel vit dans le domaine (pur) et
 * `lib/server/feature-flags.ts` le réexporte : une seule liste, utilisée par la
 * page de réglages, le contrôle d'accès et les tests.
 */
export const FLAGS_TENANT = [
  "distribution",
  "site_paiement",
  "inbox",
  "pricing",
  "reporting",
  "api",
  "integrations",
] as const;

export type FlagTenant = (typeof FLAGS_TENANT)[number];

export type FlagsTenant = Partial<Record<FlagTenant, boolean>>;

/** Libellé court d'un module, affiché dans les écrans et les refus. */
export const LIBELLES_MODULE: Record<FlagTenant, string> = {
  distribution: "Distribution",
  site_paiement: "Site et paiement",
  inbox: "Messagerie",
  pricing: "Pricing",
  reporting: "Rapports",
  api: "API partenaires",
  integrations: "Intégrations",
};

export interface RattachementModule {
  /** Préfixe de chemin (comparaison sur segments, pas sur caractères). */
  prefixe: string;
  module: FlagTenant;
  /** Libellé de ce qui ferme, affiché dans `/supervision/modules`. */
  portee: string;
}

/**
 * Rattachements chemin → module. L'ordre compte : le premier préfixe qui
 * correspond gagne, donc les plus spécifiques viennent d'abord
 * (`/hote/integrations/api` avant `/hote/integrations`).
 */
export const ROUTES_MODULES: readonly RattachementModule[] = [
  {
    prefixe: "/hote/integrations/api",
    module: "api",
    portee: "Clés API et documentation partenaires",
  },
  {
    prefixe: "/hote/integrations",
    module: "integrations",
    portee: "Intégrations (serrures, box, fournisseurs)",
  },
  {
    prefixe: "/hote/installation",
    module: "integrations",
    portee: "Installation terrain",
  },
  {
    prefixe: "/hote/acces",
    module: "integrations",
    portee: "Accès et serrures connectées",
  },
  {
    prefixe: "/hote/planning/canaux",
    module: "distribution",
    portee: "Channel manager et canaux",
  },
  {
    prefixe: "/hote/planning/import",
    module: "distribution",
    portee: "Import iCal des plateformes",
  },
  {
    prefixe: "/api/calendrier",
    module: "distribution",
    portee: "Flux iCal exporté vers les plateformes",
  },
  {
    prefixe: "/hote/annonce",
    module: "site_paiement",
    portee: "Annonce publiée sur le site public",
  },
  {
    prefixe: "/site",
    module: "site_paiement",
    portee: "Site public de l'espace",
  },
  {
    prefixe: "/reserver",
    module: "site_paiement",
    portee: "Réservation directe et paiement",
  },
  {
    prefixe: "/api/widget",
    module: "site_paiement",
    portee: "Widget de réservation embarqué",
  },
  {
    prefixe: "/hote/messages",
    module: "inbox",
    portee: "Messagerie voyageurs",
  },
  {
    prefixe: "/hote/fils",
    module: "inbox",
    portee: "Fils de conversation",
  },
  {
    prefixe: "/hote/automatisations",
    module: "inbox",
    portee: "Messages automatiques",
  },
  {
    prefixe: "/hote/prix",
    module: "pricing",
    portee: "Recommandations et grilles de prix",
  },
  {
    prefixe: "/hote/promotions",
    module: "pricing",
    portee: "Promotions et offres",
  },
  {
    prefixe: "/hote/rapports",
    module: "reporting",
    portee: "Rapports d'exploitation",
  },
  {
    prefixe: "/hote/previsions",
    module: "reporting",
    portee: "Prévisions de revenus",
  },
  {
    prefixe: "/proprio/releves",
    module: "reporting",
    portee: "Relevés propriétaires",
  },
  {
    prefixe: "/api/v1",
    module: "api",
    portee: "API partenaires v1",
  },
];

/** Découpe un chemin en segments non vides. */
function segments(chemin: string): string[] {
  return chemin
    .split("?")[0]!
    .split("#")[0]!
    .split("/")
    .filter((segment) => segment.length > 0);
}

/**
 * Le préfixe couvre-t-il le chemin ? La comparaison porte sur les segments :
 * `/api/v1` couvre `/api/v1/logements` mais pas `/api/v10` ni `/api/calendrier`.
 */
export function prefixeCouvre(prefixe: string, chemin: string): boolean {
  const cible = segments(prefixe);
  const courant = segments(chemin);
  if (cible.length === 0 || courant.length < cible.length) return false;
  return cible.every((segment, index) => courant[index] === segment);
}

/** Module dont relève un chemin, ou `null` s'il n'en relève d'aucun. */
export function moduleDeChemin(chemin: string): FlagTenant | null {
  const rattachement = ROUTES_MODULES.find((entree) =>
    prefixeCouvre(entree.prefixe, chemin),
  );
  return rattachement?.module ?? null;
}

/**
 * Modules désactivés pour un espace. `null` (aucun flag écrit) = aucun module
 * fermé : la règle 1 du commentaire d'en-tête.
 */
export function modulesDesactives(
  flags: FlagsTenant | null | undefined,
): Set<FlagTenant> {
  const fermes = new Set<FlagTenant>();
  if (!flags) return fermes;
  for (const entree of ROUTES_MODULES) {
    if (flags[entree.module] !== true) fermes.add(entree.module);
  }
  return fermes;
}

/**
 * Le chemin est-il fermé par les flags de l'espace ? `true` seulement si le
 * chemin relève d'un module et que ce module est explicitement absent ou faux.
 */
export function cheminBloque(
  chemin: string,
  flags: FlagsTenant | null | undefined,
): boolean {
  if (!flags) return false;
  const module = moduleDeChemin(chemin);
  if (!module) return false;
  return flags[module] !== true;
}

/**
 * Chemins toujours ouverts, quel que soit l'état des modules : de quoi se
 * connecter, changer de mot de passe, activer la 2FA, lire les notifications et
 * sortir de l'espace. Fermer ces chemins rendrait un espace irrécupérable par
 * son propre administrateur.
 */
export const CHEMINS_TOUJOURS_OUVERTS: readonly string[] = [
  "/hote",
  "/hote/securite",
  "/hote/preferences",
  "/hote/notifications",
  "/hote/audit",
  "/hote/rgpd",
  "/hote/utilisateurs",
  "/login",
  "/logout",
  "/two-factor",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
  "/preview",
  "/supervision",
  "/support",
  "/journal",
  "/systeme",
  "/secrets",
  "/consentement",
];

export function cheminToujoursOuvert(chemin: string): boolean {
  return CHEMINS_TOUJOURS_OUVERTS.some((prefixe) =>
    prefixeCouvre(prefixe, chemin),
  );
}

/**
 * Décision complète, celle que le hook applique : un chemin est bloqué s'il
 * relève d'un module désactivé et n'est pas toujours ouvert.
 */
export function doitFermerModule(input: {
  chemin: string;
  flags: FlagsTenant | null | undefined;
  superAdmin: boolean;
}): boolean {
  if (input.superAdmin) return false;
  if (cheminToujoursOuvert(input.chemin)) return false;
  return cheminBloque(input.chemin, input.flags);
}
