/**
 * Export PDF du guide d'un logement (spec 009, US6 / T134).
 *
 * Même contenu que le guide voyageur, dans la langue demandée (défaut du
 * logement sinon français). Aucune donnée personnelle : uniquement les
 * sections du guide. Les écritures non rendues par pdf-lib (arabe, indiennes)
 * reçoivent un message explicite dans leur langue, jamais un PDF illisible.
 */
import { error } from "@sveltejs/kit";
import { ORDRE_SECTIONS_GUIDE, langueGuideValide } from "@/domain/guide-voyageur";
import { peutVoirLogement } from "@/domain/perimetre";
import { DrizzleGuideContenusRepository } from "@/infrastructure/db/repositories/guides-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { traductionsGuideEditeur } from "@/lib/i18n-guide-editeur";
import { langueRequete } from "@/lib/server/langue";
import { genererGuidePdf } from "@/lib/server/guide-pdf";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { PolicePdfIndisponible } from "@/lib/server/polices-pdf";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const langueUi = langueRequete(event);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  if (
    !peutVoirLogement(await perimetreDeSession(session, tenantId), event.params.id)
  ) {
    error(404, traductionsGuideEditeur(langueUi).erreurLogementIntrouvable);
  }
  const logement = await new DrizzleLogementRepository().trouverParId(
    tenantId,
    event.params.id,
  );
  if (!logement) {
    error(404, traductionsGuideEditeur(langueUi).erreurLogementIntrouvable);
  }

  const langueParam = event.url.searchParams.get("langue");
  const langue =
    langueParam && langueGuideValide(langueParam)
      ? langueParam
      : (logement.guideLangueDefaut ?? "fr");
  const contenus = await new DrizzleGuideContenusRepository().listerParLogement(
    tenantId,
    logement.id,
  );
  const sections = ORDRE_SECTIONS_GUIDE.map((section) => {
    const contenu = contenus.find(
      (entree) => entree.section === section && entree.langue === langue,
    );
    return contenu
      ? { section, titre: contenu.titre, corps: contenu.corps }
      : null;
  }).filter((entree) => entree !== null);

  try {
    const octets = await genererGuidePdf({
      nomLogement: logement.nom,
      code: logement.code,
      langue,
      sections,
    });
    return new Response(Buffer.from(octets), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="guide-${logement.code}-${langue}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (erreur) {
    if (!(erreur instanceof PolicePdfIndisponible)) throw erreur;
    return new Response(catalogueInvite(langue).voyageur.guidePdfIndisponible, {
      status: 422,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "private, no-store",
      },
    });
  }
};
