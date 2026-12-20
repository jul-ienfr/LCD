import { chargerDocumentFacture } from "@/infrastructure/adapters/document-facture";
import { verifierTokenFacture } from "@/lib/facture-token";
import { langueRequete } from "@/lib/server/langue";
import { traductionsFactures } from "@/lib/i18n-factures";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import type { RequestHandler } from "./$types";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const ROLES = ["admin", "hote", "comptable"];

export const GET: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const { params, url, locals } = event;
  const t = traductionsFactures(langueRequete(event));
  let tenantId: string | null = null;
  const token = url.searchParams.get("t");
  if (token) {
    const payload = verifierTokenFacture(token);
    if (!payload || payload.factureId !== params.id) {
      return new Response(tApi.lienInvalideExpire, { status: 401 });
    }
    tenantId = payload.tenantId;
  } else {
    const session = locals.session;
    const refus = verifierAccesApi(session, ROLES);
    if (refus) return refus;
    tenantId = tenantIdDeSession(session!);
  }

  const document = await chargerDocumentFacture(tenantId, params.id);
  if (!document) return new Response(t.factureIntrouvable, { status: 404 });

  return new Response(Buffer.from(document.pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${document.facture.numero}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
};
