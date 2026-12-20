import { error } from "@sveltejs/kit";
import { peutVoirLogement } from "@/domain/perimetre";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { creerTokenCalendrier } from "@/lib/calendrier-token";
import { traductionsDetails } from "@/lib/i18n-details";
import { traductionsEtatsDesLieux } from "@/lib/i18n-etats-des-lieux";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsDetails(langue);
  const tEdl = traductionsEtatsDesLieux(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const perimetre = await perimetreDeSession(session, tenantId);
  // Un logement hors périmètre est un 404, pas une page vide : l'existence
  // même du logement n'est pas révélée.
  if (!peutVoirLogement(perimetre, event.params.id)) {
    error(404, tEdl.logementIntrouvable);
  }
  const logement = await new DrizzleLogementRepository().trouverParId(
    tenantId,
    event.params.id,
  );
  if (!logement) error(404, tEdl.logementIntrouvable);

  const token = creerTokenCalendrier({
    tenantId,
    logementId: logement.id,
  });

  return {
    t,
    logement: { id: logement.id, nom: logement.nom, code: logement.code },
    url: `/api/calendrier/${logement.id}?t=${encodeURIComponent(token)}`,
  };
};
