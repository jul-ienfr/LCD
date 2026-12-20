import { nomFichierElectronique } from "@/domain/facturation-electronique";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const ROLES = ["admin", "hote", "comptable"];

export const GET: RequestHandler = async ({ params, locals, request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const session = locals.session;
  const refus = verifierAccesApi(session, ROLES);
  if (refus) return refus;
  const tenantId = tenantIdDeSession(session!);
  const facture = await new DrizzleFactureRepository().trouver(
    tenantId,
    params.id,
  );
  if (
    !facture ||
    !facture.fichierElectronique ||
    !facture.formatElectronique
  ) {
    return new Response(tApi.fichierElectroniqueIntrouvable, { status: 404 });
  }
  return new Response(facture.fichierElectronique, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "content-disposition": `attachment; filename="${nomFichierElectronique(facture.numero, facture.formatElectronique)}"`,
      "cache-control": "private, no-store",
    },
  });
};
