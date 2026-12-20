/**
 * /hote/portes — inventaire site → intercom → porte → logements (spec 007).
 *
 * Création de site, d'intercom, de porte, et association porte↔logements.
 * Aucun entity_id n'est manipulé ici : `scriptCible` est un nom logique.
 */

import { isRedirect } from "@sveltejs/kit";
import { DrizzlePortesRepository } from "@/infrastructure/db/repositories/portes-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleCommandesLocalesRepository } from "@/infrastructure/db/repositories/commandes-locales-repository";
import {
  genererJetonAgent,
  transportAgentValide,
} from "@/domain/agent-local";
import { logErreur } from "@/lib/logger";
import { langueRequete } from "@/lib/server/langue";
import { ouvrirDepuisLcd } from "@/lib/server/service-ouverture";
import { exigerGestionLogement, filtrerParPerimetre } from "@/domain/perimetre";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { etatBox } from "@/lib/server/sites-config";
import type { Actions, PageServerLoad } from "./$types";
import { traductionsPortes } from "@/lib/i18n-portes";

const TYPES = ["gache_immeuble", "gache_logement", "portail"] as const;
const PROFILS = ["standard", "strict", "libre"] as const;
const MODELES = ["audio", "video"] as const;

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsPortes(langueRequete(event));
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const portes = new DrizzlePortesRepository();
  const logementsRepo = new DrizzleLogementRepository();

  // Recherche de logement : un parc réel compte des milliers de lignes. Rendre
  // toutes les cases à cocher produisait une page de plusieurs mégaoctets et
  // empêchait l'association d'aboutir. On n'affiche donc que les logements
  // DÉJÀ associés, plus le résultat d'une recherche explicite.
  const recherche = (event.url.searchParams.get("recherche") ?? "").trim();
  const perimetre = await perimetreDeSession(session, tenantId);
  const [sites, inventaire, trouvesBruts] = await Promise.all([
    portes.listerSites(tenantId),
    portes.listerInventaire(tenantId),
    recherche
      ? logementsRepo.listerParTenant(tenantId).then((liste) =>
          liste
            .filter(
              (l) =>
                l.code.toLowerCase().includes(recherche.toLowerCase()) ||
                l.nom.toLowerCase().includes(recherche.toLowerCase()),
            )
            .slice(0, 20),
        )
      : Promise.resolve([]),
  ]);
  const trouves = filtrerParPerimetre(perimetre, trouvesBruts);

  const etats = await Promise.all(
    sites.map(async (site) => ({
      boxId: site.boxId,
      enLigne: (await etatBox(site.boxId)).enLigne,
    })),
  );
  const enLigne = new Map(etats.map((e) => [e.boxId, e.enLigne]));

  const intercomsParSite = await Promise.all(
    sites.map(async (site) => ({
      siteId: site.id,
      intercoms: await portes.listerIntercoms(tenantId, site.id),
    })),
  );
  const intercoms = new Map(intercomsParSite.map((i) => [i.siteId, i.intercoms]));

  // Logements autorisés par porte, avec leur identifiant : l'ouverture a besoin
  // de l'UUID du logement, pas de son seul code affiché. On ne charge que les
  // logements réellement associés, jamais tout le parc.
  const codesAssocies = new Set(inventaire.flatMap((e) => e.logements));
  const parCode = new Map(
    filtrerParPerimetre(
      perimetre,
      trouves.length > 0
        ? trouves
        : await logementsRepo
            .listerParTenant(tenantId)
            .then((liste) => liste.filter((l) => codesAssocies.has(l.code))),
    ).map((l) => [l.code, l]),
  );
  const logementsParPorte = new Map<string, Array<{ id: string; code: string; nom: string }>>();
  for (const entree of inventaire) {
    logementsParPorte.set(
      entree.porte.id,
      entree.logements
        .map((code) => parCode.get(code))
        .filter((l): l is NonNullable<typeof l> => Boolean(l))
        .map((l) => ({ id: l.id, code: l.code, nom: l.nom })),
    );
  }

  return { t,
    langue: langueRequete(event),
    // Aucun jeton, aucune URL de jeton : `baseUrl` n'est pas renvoyé à l'UI.
    sites: sites.map((site) => ({
      id: site.id,
      code: site.code,
      nom: site.nom,
      boxId: site.boxId,
      runtime: site.runtime,
      enLigne: enLigne.get(site.boxId) ?? false,
      // Agent local : jamais le hash ni le jeton, seulement de quoi savoir
      // s'il est appairé et quand il a parlé pour la dernière fois.
      agent: {
        actif: Boolean(site.agentTokenHash),
        prefixe: site.agentTokenPrefixe,
        transport: site.agentTransport,
        dernierContactLe: site.agentDernierContactLe,
        version: site.agentVersion,
      },
      intercoms: (intercoms.get(site.id) ?? []).map((i) => ({
        id: i.id,
        deviceApiId: i.deviceApiId,
        kind: i.kind,
        libelle: i.libelle,
        videoIndisponible: i.kind === "audio",
      })),
      portes: inventaire
        .filter((p) => p.site.id === site.id)
        .map((p) => ({
          id: p.porte.id,
          code: p.porte.code,
          type: p.porte.type,
          scriptCible: p.porte.scriptCible,
          guardProfile: p.porte.guardProfile,
          deviceApiId: p.deviceApiId,
          logements: p.logements,
          utilisee: p.logements.length > 0,
          // Pour l'ouverture : le premier logement autorisé est proposé par
          // défaut, mais l'utilisateur peut choisir lequel agit. Une porte
          // sans logement associé ne peut pas être ouverte (US4).
          logementsOuverture: (logementsParPorte.get(p.porte.id) ?? []).map(
            (l) => ({ id: l.id, code: l.code, nom: l.nom }),
          ),
        })),
    })),
    // Liste de recherche : au plus 20 logements, pour cocher une association.
    // Les logements déjà associés restent visibles sur chaque porte.
    logements: trouves.map((l) => ({ id: l.id, code: l.code, nom: l.nom })),
    recherche,
    totalLogements: parCode.size,
    types: TYPES,
    profils: PROFILS,
    modeles: MODELES,
  };
};

export const actions: Actions = {
  creerSite: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    const code = texte(donnees, "code");
    const nom = texte(donnees, "nom");
    const boxId = texte(donnees, "boxId");
    const baseUrl = texte(donnees, "baseUrl");
    const jetonRef = texte(donnees, "jetonRef");

    if (!code || !nom || !boxId || !baseUrl) {
      return { erreur: "erreurChampsRequis" };
    }
    // HTTPS obligatoire : le micro du talk ne fonctionne qu'en contexte sûr.
    if (!baseUrl.startsWith("https://")) {
      return { erreur: "erreurUrlHttps" };
    }

    const resultat = await new DrizzlePortesRepository().creerSite({
      tenantId,
      code,
      nom,
      boxId,
      baseUrl,
      jetonRef: jetonRef || null,
    });
    if (!resultat.ok) return { erreur: "erreurCodePris" };
    return { ok: "okSiteCree" };
  },

  /**
   * Appaire (ou ré-appaire) l'agent local du site. Le jeton en clair n'est
   * rendu qu'ici, une seule fois : la base ne garde que son empreinte.
   */
  agentJeton: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const siteId = texte(donnees, "siteId");

    const portes = new DrizzlePortesRepository();
    const site = siteId ? await portes.trouverSite(tenantId, siteId) : null;
    if (!site) return { erreur: "erreurChampsRequis" };

    const jeton = genererJetonAgent();
    await new DrizzleCommandesLocalesRepository().definirJetonAgent(
      tenantId,
      siteId,
      { hash: jeton.hash, prefixe: jeton.prefixe },
    );
    return { ok: "okAgentJeton", jeton: jeton.jeton };
  },

  agentTransport: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const siteId = texte(donnees, "siteId");
    const transport = texte(donnees, "transport");
    if (!siteId || !transportAgentValide(transport)) {
      return { erreur: "erreurChampsRequis" };
    }
    const site = await new DrizzlePortesRepository().trouverSite(
      tenantId,
      siteId,
    );
    if (!site) return { erreur: "erreurChampsRequis" };
    await new DrizzleCommandesLocalesRepository().definirTransportAgent(
      tenantId,
      siteId,
      transport,
    );
    return { ok: "okAgentTransport" };
  },

  agentRevoquer: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const siteId = texte(donnees, "siteId");
    const site = siteId
      ? await new DrizzlePortesRepository().trouverSite(tenantId, siteId)
      : null;
    if (!site) return { erreur: "erreurChampsRequis" };

    // Deux étapes (FR-039) : révoquer coupe l'agent et ses commandes en cours.
    exigerConfirmation(donnees, {
      action: "agentRevoquer",
      retour: "/hote/portes",
      cible: siteId,
    });

    await new DrizzleCommandesLocalesRepository().definirJetonAgent(
      tenantId,
      siteId,
      { hash: null, prefixe: null },
    );
    return { ok: "okAgentRevoque" };
  },

  creerIntercom: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    const siteId = texte(donnees, "siteId");
    const deviceApiId = Number(texte(donnees, "deviceApiId"));
    const kind = texte(donnees, "kind");
    const libelle = texte(donnees, "libelle");

    if (!siteId || !libelle || !Number.isInteger(deviceApiId) || deviceApiId <= 0) {
      return { erreur: "erreurChampsRequis" };
    }
    if (!MODELES.includes(kind as (typeof MODELES)[number])) {
      return { erreur: "erreurType" };
    }

    const resultat = await new DrizzlePortesRepository().creerIntercom({
      tenantId,
      siteId,
      deviceApiId,
      kind: kind as (typeof MODELES)[number],
      libelle,
    });
    if (!resultat.ok) {
      return { erreur: resultat.erreur === "device_deja_pris" ? "erreurDevicePris" : "erreurChampsRequis" };
    }
    return { ok: "okIntercomCree" };
  },

  creerPorte: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    const siteId = texte(donnees, "siteId");
    const code = texte(donnees, "code");
    const type = texte(donnees, "type");
    const scriptCible = texte(donnees, "scriptCible");
    const guardProfile = texte(donnees, "guardProfile") || "standard";
    const intercomId = texte(donnees, "intercomId");

    if (!siteId || !code || !scriptCible) return { erreur: "erreurChampsRequis" };
    if (!TYPES.includes(type as (typeof TYPES)[number])) return { erreur: "erreurType" };
    if (!PROFILS.includes(guardProfile as (typeof PROFILS)[number])) {
      return { erreur: "erreurType" };
    }

    const resultat = await new DrizzlePortesRepository().creerPorte({
      tenantId,
      siteId,
      intercomId: intercomId || null,
      code,
      type: type as (typeof TYPES)[number],
      scriptCible,
      guardProfile: guardProfile as (typeof PROFILS)[number],
    });
    if (!resultat.ok) {
      return { erreur: resultat.erreur === "site_inconnu" ? "erreurChampsRequis" : "erreurCodePris" };
    }
    return { ok: "okPorteCreee" };
  },

  associer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    const porteId = texte(donnees, "porteId");
    const logementIds = donnees
      .getAll("logementIds")
      .map((v) => String(v))
      .filter(Boolean);

    if (!porteId) return { erreur: "erreurChampsRequis" };
    const perimetre = await perimetreDeSession(session, tenantId);
    for (const logementId of logementIds) {
      exigerGestionLogement(perimetre, logementId);
    }

    try {
      const resultat = await new DrizzlePortesRepository().associer(
        tenantId,
        porteId,
        logementIds,
      );
      if (!resultat.ok) {
        return { erreur: resultat.erreur === "hors_tenant" ? "erreurChampsRequis" : "erreurInattendue" };
      }
      return { ok: "okAssocie" };
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      logErreur("portes.associer", erreur, { tenantId, porteId });
      return { erreur: "erreurInattendue" };
    }
  },

  /**
   * Ouverture d'une porte depuis l'écran (spec 007, US4).
   *
   * Deux étapes : le premier geste est un lien de confirmation (composant
   * `ConfirmationAction`), le second est ce POST, qui exige
   * `confirmation=ouvrir`. Sans cette seconde étape, une ouverture partirait
   * d'un simple clic — exactement ce que le contrat interdit.
   *
   * Le motif renvoyé est une clé d'i18n, jamais un texte : la page l'affiche
   * dans la langue active.
   */
  ouvrir: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    // La confirmation est une exigence, pas un ornement (FR-010).
    if (texte(donnees, "confirmation") !== "ouvrir") {
      return { erreur: "ouvrirConfirmationRequise" };
    }

    const porteId = texte(donnees, "porteId");
    const logementId = texte(donnees, "logementId");
    if (!porteId || !logementId) return { erreur: "erreurChampsRequis" };
    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );

    try {
      const issue = await ouvrirDepuisLcd({
        tenantId,
        logementId,
        porteId,
        confirme: true,
        source: "manuel",
        acteur: session.user.email ?? session.user.id,
      });
      if (issue.type === "hors_tenant") {
        return { erreur: "ouvrirNonAutorise" };
      }
      const { outcome, reason } = issue.resultat;
      if (outcome === "performed") return { ok: "ouvrirSucces" };
      return { erreur: cleMotif(reason) };
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      logErreur("portes.ouvrirEcran", erreur, { tenantId, porteId });
      return { erreur: "erreurInattendue" };
    }
  },
};

/** Motif d'échec → clé du dictionnaire `i18n-portes`. */
function cleMotif(motif: string): string {
  switch (motif) {
    case "cooldown_active":
      return "ouvrirCooldown";
    case "non_autorise":
      return "ouvrirNonAutorise";
    case "box_injoignable":
      return "ouvrirBoxInjoignable";
    case "porte_inactive":
      return "ouvrirPorteInactive";
    case "confirmation_requise":
      return "ouvrirConfirmationRequise";
    default:
      return "ouvrirGardeRefusee";
  }
}
