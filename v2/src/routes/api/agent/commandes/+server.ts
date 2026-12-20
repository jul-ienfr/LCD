/**
 * POST /api/agent/commandes — l'agent local réclame son lot de commandes.
 *
 * Authentification : `Authorization: Bearer lcd_agent_…` (jeton propre au
 * site, créé dans /hote/portes). L'agent interroge LCD en sortant, par HTTPS
 * public ou par WireGuard : aucun port entrant n'est ouvert dans
 * l'appartement.
 *
 * Corps : `{ agent?: string, version?: string, limite?: number }`.
 * Réponse : les commandes réclamées avec leur bail, et le site reconnu.
 *
 * Un appel sans commande est normal : c'est aussi le battement de cœur.
 */
import type { RequestHandler } from "./$types";
import { DrizzleCommandesLocalesRepository } from "@/infrastructure/db/repositories/commandes-locales-repository";
import { nomAgentValide } from "@/domain/agent-local";
import {
  authentifierAgent,
  jsonAgent,
} from "@/lib/server/agent-local";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

export const POST: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const auth = await authentifierAgent(request);
  if (!auth.ok) return auth.reponse;
  const { site } = auth.agent;

  let corps: Record<string, unknown> = {};
  try {
    const texte = await request.text();
    if (texte.trim()) {
      const valeur = JSON.parse(texte) as unknown;
      if (typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)) {
        corps = valeur as Record<string, unknown>;
      }
    }
  } catch {
    return jsonAgent(
      { ok: false, erreur: { code: "CORPS_INVALIDE", message: tApi.jsonInvalide } },
      400,
    );
  }

  const agent =
    typeof corps.agent === "string" && nomAgentValide(corps.agent)
      ? corps.agent.trim()
      : `agent-${site.code}`;
  const version =
    typeof corps.version === "string" ? corps.version.slice(0, 80) : null;
  const limiteDemandee =
    typeof corps.limite === "number" ? corps.limite : 5;
  const attenteMs = Math.min(
    Math.max(
      typeof corps.attenteMs === "number" && Number.isFinite(corps.attenteMs)
        ? corps.attenteMs
        : 0,
      0,
    ),
    25_000,
  );

  const repo = new DrizzleCommandesLocalesRepository();
  await repo.marquerContactSite(site.tenantId, site.id, version);

  // Long-poll : l'agent garde la connexion ouverte au lieu de frapper toutes
  // les 5 s. Une commande part donc en moins d'une seconde, sans charge de
  // scrutation. Chaque passage reprend un bail dans sa propre transaction ;
  // on ne tient jamais de verrou pendant l'attente.
  const echeance = Date.now() + attenteMs;
  let commandes = await repo.prendre(
    site.tenantId,
    site.id,
    agent,
    limiteDemandee,
  );
  while (
    commandes.length === 0 &&
    Date.now() < echeance &&
    !request.signal.aborted
  ) {
    await new Promise<void>((resolve) => setTimeout(resolve, 400));
    commandes = await repo.prendre(
      site.tenantId,
      site.id,
      agent,
      limiteDemandee,
    );
  }

  return jsonAgent({
    ok: true,
    site: {
      code: site.code,
      nom: site.nom,
      transport: site.agentTransport,
    },
    commandes: commandes.map((commande) => ({
      ref: commande.ref,
      type: commande.type,
      payload: commande.payload,
      createdAt: commande.creeLe,
      expireLe: commande.expireLe,
      bailJusqua: commande.verrouilleJusqua,
    })),
  });
};
