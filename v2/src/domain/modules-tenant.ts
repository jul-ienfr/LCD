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
 *
 * Pourquoi `préfixeCouvre("/api/v1", "/api/v10")` est faux : la comparaison
 * porte sur les segments. Un `startsWith` aurait ouvert `/api/v10` en croyant
 * servir `/api/v1`.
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

/**
 * Segments non vides du chemin. Les segments sont décodés : `/site/a%20b`
 * vaut `a b`, et un préfixe `/hote/messages` ne se laisse pas contourner par
 * un encodage de caractère équivalent.
 */
function segments(chemin: string): string[] {
  return chemin
    .split("?")[0]!
    .split("#")[0]!
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .map((segment) => segment.toLowerCase());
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
 * Ce module est-il fermé par ces flags ? `false` tant qu'aucun flag n'est
 * écrit : la règle 1 du commentaire d'en-tête. Seule une valeur explicitement
 * `true` ouvre un module dès que des flags existent.
 */
export function moduleFerme(
  flags: FlagsTenant | null | undefined,
  module: FlagTenant,
): boolean {
  if (!flags) return false;
  return flags[module] !== true;
}

/**
 * Modules désactivés pour un espace. `null` (aucun flag écrit) = aucun module
 * fermé : la règle 1 du commentaire d'en-tête.
 */
export function modulesDesactives(
  flags: FlagsTenant | null | undefined,
): Set<FlagTenant> {
  const fermes = new Set<FlagTenant>();
  for (const module of FLAGS_TENANT) {
    if (moduleFerme(flags, module)) fermes.add(module);
  }
  return fermes;
}

/**
 * Chemins rattachés à un module mais jamais fermés par lui : le règlement d'un
 * séjour déjà réservé (`/reserver/RES-…` et son paiement). Fermer la vente ne
 * doit pas empêcher un voyageur de payer ce qu'il doit, ni l'hôte d'encaisser :
 * un engagement a déjà été pris, et une fermeture laisserait le voyageur sans
 * moyen de régler.
 */
const CHEMINS_HORS_FERMETURE: readonly RegExp[] = [
  /^\/reserver\/[^/]+(?:\/|$)/,
];

export function cheminHorsFermeture(chemin: string): boolean {
  return CHEMINS_HORS_FERMETURE.some((motif) => motif.test(chemin));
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
  if (cheminHorsFermeture(chemin)) return false;
  const module = moduleDeChemin(chemin);
  if (!module) return false;
  return moduleFerme(flags, module);
}

/**
 * Chemins toujours ouverts, quel que soit l'état des modules : de quoi se
 * connecter, changer de mot de passe, activer la 2FA, lire les notifications et
 * sortir de l'espace. Fermer ces chemins rendrait un espace irrécupérable par
 * son propre administrateur.
 */
export const CHEMINS_TOUJOURS_OUVERTS: readonly string[] = [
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

/**
 * Chemins ouverts **exactement**, sans couvrir leurs sous-chemins. Le tableau
 * de bord est de ceux-là : `/hote` doit rester joignable (c'est là que le
 * refus renvoie), mais `/hote/messages` ne doit pas s'ouvrir par ricochet —
 * une liste de préfixes l'aurait fait, et le contrôle n'aurait plus rien fermé.
 */
export const CHEMINS_EXACTS_OUVERTS: readonly string[] = ["/hote"];

export function cheminToujoursOuvert(chemin: string): boolean {
  const normalise = segments(chemin).join("/");
  if (CHEMINS_EXACTS_OUVERTS.some((exact) => segments(exact).join("/") === normalise)) {
    return true;
  }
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
