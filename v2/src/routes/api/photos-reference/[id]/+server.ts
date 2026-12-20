import { error } from "@sveltejs/kit";
import { extname } from "node:path";
import { DrizzlePhotoReferenceRepository } from "@/infrastructure/db/repositories/photo-reference-repository";
import { logErreur } from "@/lib/logger";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import { stockageFichiers } from "@/lib/server/stockage";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

export const GET: RequestHandler = async ({ params, locals, request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const refus = verifierAccesApi(locals.session, ["admin", "hote"]);
  if (refus) return refus;

  const tenantId = tenantIdDeSession(locals.session!);
  const photo = await new DrizzlePhotoReferenceRepository().trouverParId(
    tenantId,
    params.id,
  );
  if (!photo) error(404, tApi.photoIntrouvable);

  try {
    const octets = await stockageFichiers().get(photo.chemin);
    return new Response(new Uint8Array(octets), {
      headers: {
        "Content-Type": photo.contentType,
        "Content-Length": String(photo.tailleOctets),
        "Cache-Control": "private, max-age=3600",
        "Content-Disposition": `inline; filename="${photo.ref}${extname(photo.chemin)}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (erreur) {
    logErreur("api.photos-reference.lire", erreur, { photoId: photo.id });
    error(404, tApi.photoIndisponible);
  }
};
