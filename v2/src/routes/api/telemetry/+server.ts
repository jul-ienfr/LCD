import { json } from "@sveltejs/kit";
import { capturerErreur } from "@/lib/telemetry";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const TAILLE_MAX = 10_000;

export const POST: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (!process.env.SENTRY_DSN) {
    return new Response(null, { status: 204 });
  }

  const texte = await request.text();
  if (texte.length > TAILLE_MAX) {
    return new Response(tApi.payloadTropVolumineuxSansPoint, { status: 413 });
  }

  let corps: { message?: unknown; digest?: unknown; stack?: unknown; path?: unknown };
  try {
    corps = JSON.parse(texte) as typeof corps;
  } catch {
    return json({ ok: false, erreur: tApi.jsonInvalide }, { status: 400 });
  }

  const message =
    typeof corps.message === "string" && corps.message.trim()
      ? corps.message.trim().slice(0, 500)
      : tApi.erreurClientInconnue;
  const erreur = new Error(message);
  erreur.name = "ErreurClient";
  if (typeof corps.stack === "string") {
    erreur.stack = corps.stack.slice(0, 5_000);
  }

  await capturerErreur("client", erreur, {
    digest: typeof corps.digest === "string" ? corps.digest.slice(0, 200) : undefined,
    path: typeof corps.path === "string" ? corps.path.slice(0, 500) : undefined,
    userAgent: request.headers.get("user-agent")?.slice(0, 200),
  });

  return new Response(null, { status: 204 });
};
