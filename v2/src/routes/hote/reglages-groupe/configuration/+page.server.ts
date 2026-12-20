import { fail, isRedirect, redirect } from "@sveltejs/kit";
import {
  OPTIONS_IMPORT_DEFAUT,
  validerConfiguration,
  type ConfigurationPortable,
} from "@/domain/configuration-portable";
import {
  appliquerImport,
  exporterConfiguration,
  previsualiserImport,
} from "@/lib/server/configuration-portable";
import {
  traductionsConfigurationPortable,
} from "@/lib/i18n-configuration-portable";
import { logAudit } from "@/lib/server/audit";
import { logErreur } from "@/lib/logger";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { langueRequete } from "@/lib/server/langue";
import type { Actions, PageServerLoad } from "./$types";
import { traductionsNavigation } from "@/lib/i18n-nav";

/**
 * Configuration portable (spec 006, FR-059).
 *
 * L'export est un simple lien vers `/api/exports/configuration` : le
 * téléchargement reste un GET, réutilisable depuis le navigateur. L'import se
 * fait en deux temps — prévisualisation, puis confirmation explicite — pour
 * qu'un fichier ne modifie jamais un espace sans que l'opérateur ait vu ce qui
 * change (FR-039, action non réversible sur les réglages).
 */

/** Une configuration importable reste petite : 2 Mo, comme la route d'aperçu. */
const TAILLE_MAX = 2 * 1024 * 1024;

function optionsDepuis(donnees: FormData) {
  return {
    ...OPTIONS_IMPORT_DEFAUT,
    appliquerFiscal: donnees.get("appliquerFiscal") !== null,
    appliquerModules: donnees.get("appliquerModules") !== null,
    appliquerReglages: donnees.get("appliquerReglages") !== null,
    creerLogementsInconnus: donnees.get("modeStrict") === null,
  };
}

/** Lit le fichier téléversé et rend la configuration validée, ou un refus. */
async function lireFichier(
  donnees: FormData,
  t: ReturnType<typeof traductionsConfigurationPortable>,
): Promise<
  | { ok: true; configuration: ConfigurationPortable; avertissements: string[] }
  | { ok: false; erreurs: string[] }
> {
  const fichier = donnees.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) {
    return { ok: false, erreurs: [t.importFichier] };
  }
  if (fichier.size > TAILLE_MAX) {
    return { ok: false, erreurs: [t.importLimite] };
  }
  let texte: string;
  try {
    texte = await fichier.text();
  } catch {
    return { ok: false, erreurs: [t.importErreurs] };
  }
  const validation = validerConfiguration(texte);
  if (!validation.ok || !validation.valeur) {
    return { ok: false, erreurs: validation.erreurs };
  }
  return {
    ok: true,
    configuration: validation.valeur,
    avertissements: validation.avertissements,
  };
}

/**
 * Le fichier est renvoyé au client dans un champ caché pour le second temps :
 * l'opérateur confirme exactement le fichier qu'il a prévisualisé, sans
 * relire le disque. Une taille maximale s'applique aussi à ce champ, pour
 * qu'un fichier géant ne devienne pas un champ de formulaire.
 */
function jsonConfirme(donnees: FormData): string | null {
  const brut = donnees.get("configuration");
  if (typeof brut !== "string" || brut.length === 0 || brut.length > TAILLE_MAX) {
    return null;
  }
  return brut;
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsConfigurationPortable(langue);
  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin"]);
  const tenantId = tenantIdDeSession(session);
  const parametres = event.url.searchParams;
  return { tNav,
    langue,
    t: traductionsConfigurationPortable(langue),
    apercu: null,
    fichierSource: null,
    erreurs: null,
    avertissements: null,
    // Résultat de l'import, lu côté serveur : la page reste correcte sans
    // JavaScript (rendu SSR, pas de `window`).
    ok: parametres.get("ok"),
    crees: Number(parametres.get("crees") ?? "0") || 0,
    modifies: Number(parametres.get("modifies") ?? "0") || 0,
  };
};

export const actions = {
  previsualiser: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const t = traductionsConfigurationPortable(langueRequete(event));
    const donnees = await event.request.formData();

    const lecture = await lireFichier(donnees, t);
    if (!lecture.ok) {
      return fail(400, {
        erreurs: lecture.erreurs,
        apercu: null,
        fichierSource: null,
        avertissements: null,
      });
    }

    try {
      const diff = await previsualiserImport(tenantId, lecture.configuration);
      return {
        apercu: diff,
        fichierSource: {
          slug: lecture.configuration.source?.slug ?? "—",
          exporteLe: lecture.configuration.exporteLe,
          exporte: JSON.stringify(lecture.configuration),
        },
        avertissements: lecture.avertissements,
        erreurs: null,
      };
    } catch (erreur) {
      logErreur("configuration-portable.previsualiser", erreur, { tenantId });
      return fail(500, {
        erreurs: [t.erreurInattendue],
        apercu: null,
        fichierSource: null,
        avertissements: null,
      });
    }
  },

  appliquer: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const t = traductionsConfigurationPortable(langueRequete(event));
    const donnees = await event.request.formData();

    // Le fichier vient du formulaire de confirmation : il a déjà été validé
    // et prévisualisé une fois, mais on le revalide — un formulaire peut
    // toujours être rejoué avec un autre contenu.
    const brut = jsonConfirme(donnees);
    if (!brut) {
      return fail(400, {
        erreurs: [t.importErreurs],
        apercu: null,
        fichierSource: null,
        avertissements: null,
      });
    }
    const validation = validerConfiguration(brut);
    if (!validation.ok || !validation.valeur) {
      return fail(400, {
        erreurs: validation.erreurs,
        apercu: null,
        fichierSource: null,
        avertissements: null,
      });
    }

    try {
      const resultat = await appliquerImport(
        tenantId,
        validation.valeur,
        optionsDepuis(donnees),
        session.user.email ?? null,
      );

      await logAudit(event, {
        action: "configuration.importer",
        cible: tenantId,
        payload: {
          applique: resultat.applique,
          source: validation.valeur.source?.slug ?? null,
          crees: resultat.diff.resume.crees,
          modifies: resultat.diff.resume.modifies,
          zonesCreees: resultat.diff.resume.zonesACreer,
          fiscal: resultat.diff.resume.fiscal,
          modules: resultat.diff.resume.modules,
          reglages: donnees.get("appliquerReglages") !== null,
        },
      });

      const n = resultat.diff.resume;
      redirect(
        303,
        `/hote/reglages-groupe/configuration?ok=${resultat.applique ? "applique" : "rien"}&crees=${n.crees}&modifies=${n.modifies}`,
      );
    } catch (erreur) {
      // `redirect` de SvelteKit est levé, pas retourné : ne pas le masquer.
      if (isRedirect(erreur)) throw erreur;
      logErreur("configuration-portable.importer", erreur, { tenantId });
      return fail(500, {
        erreurs: [t.erreurInattendue],
        apercu: null,
        fichierSource: null,
        avertissements: null,
      });
    }
  },
} satisfies Actions;
