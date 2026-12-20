/**
 * POST /api/agent/commandes/[ref]/resultat — l'agent local rend son résultat.
 *
 * L'appel est idempotent : un agent qui rejoue après une réponse perdue
 * retrouve la commande terminale et ne réapplique rien. Un résultat arrivé
 * après reprise du bail par un autre agent est refusé (409), sans écraser.
 */
import type { RequestHandler } from "./$types";
import { DrizzleCommandesLocalesRepository } from "@/infrastructure/db/repositories/commandes-locales-repository";
import {
  authentifierAgent,
  appliquerCommandeLocale,
  jsonAgent,
} from "@/lib/server/agent-local";
import { logErreur } from "@/lib/logger";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const REF_MAX = 200;

export const POST: RequestHandler = async ({ request, params, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const ref = params.ref ?? "";
  if (!ref || ref.length > REF_MAX) {
    return jsonAgent(
      { ok: false, erreur: { code: "REF_INVALIDE", message: tApi.referenceAbsenteTropLongue } },
      400,
    );
  }

  const repo = new DrizzleCommandesLocalesRepository();
  const auth = await authentifierAgent(request, { repo });
  if (!auth.ok) return auth.reponse;
  const { site } = auth.agent;

  let corps: Record<string, unknown>;
  try {
    const valeur = (await request.json()) as unknown;
    if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) {
      throw new Error("objet attendu");
    }
    corps = valeur as Record<string, unknown>;
  } catch {
    return jsonAgent(
      { ok: false, erreur: { code: "CORPS_INVALIDE", message: tApi.jsonInvalide } },
      400,
    );
  }

  const statut = corps.statut;
  if (statut !== "reussie" && statut !== "echec") {
    return jsonAgent(
      {
        ok: false,
        erreur: {
          code: "STATUT_INVALIDE",
          message: tApi.statutAttendu,
        },
      },
      400,
    );
  }

  const resultat =
    typeof corps.resultat === "object" &&
    corps.resultat !== null &&
    !Array.isArray(corps.resultat)
      ? (corps.resultat as Record<string, unknown>)
      : null;
  const erreur =
    typeof corps.erreur === "string" ? corps.erreur.slice(0, 2000) : null;
  const agent =
    typeof corps.agent === "string" && corps.agent.trim()
      ? corps.agent.trim().slice(0, 80)
      : `agent-${site.code}`;

  const commande = await repo.terminer(
    site.tenantId,
    site.id,
    ref,
    agent,
    { statut, resultat, erreur },
  );
  if (!commande) {
    return jsonAgent(
      {
        ok: false,
        erreur: {
          code: "BAIL_PERDU",
          message:
            tApi.commandeInconnue,
        },
      },
      409,
    );
  }

  let applique = false;
  if (commande.statut === "reussie") {
    try {
      applique = await appliquerCommandeLocale(commande, { repo });
    } catch (cause) {
      logErreur("agent.commandes.application", cause, {
        tenantId: site.tenantId,
        siteId: site.id,
        ref,
      });
      // La commande reste `reussie` mais non appliquée : l'agent peut rejouer
      // son résultat, l'application repartira de la même commande.
      return jsonAgent(
        {
          ok: false,
          erreur: {
            code: "APPLICATION_ECHOUEE",
            message: tApi.resultatNonApplique,
          },
        },
        500,
      );
    }
  }

  return jsonAgent({
    ok: true,
    statut: commande.statut,
    applique,
    termineLe: commande.termineLe,
  });
};
