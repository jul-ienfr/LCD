import { joursDuMois, moisCourant, moisValide } from "@/domain/calendrier";
import { genererFacturXXml } from "@/domain/factur-x";
import { mediateurDepuisEnv, mentionMediation } from "@/domain/mediation";
import { creerZip } from "@/domain/zip";
import { ObtenirParametresFiscaux } from "@/application/use-cases/parametres-fiscaux";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleParametresFiscauxRepository } from "@/infrastructure/db/repositories/parametres-fiscaux-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { filtrerParLogement, filtrerParPerimetre } from "@/domain/perimetre";
import { env } from "@/lib/env";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

function nomFichierSur(numero: string, id: string): string {
  const base = numero.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return `${base || id}.xml`;
}

export const GET: RequestHandler = async ({ locals, url, request, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const session = locals.session;
  const refus = verifierAccesApi(session, ["admin", "hote", "comptable"]);
  if (refus) return refus;

  const moisParam = url.searchParams.get("mois");
  const mois = moisParam && moisValide(moisParam) ? moisParam : moisCourant();
  const jours = joursDuMois(mois);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (!premier || !dernier) {
    return new Response(tApi.moisInvalide, { status: 400 });
  }

  const tenantId = tenantIdDeSession(session!);
  const { zoneId } = await resoudreFiltreZone(url, tenantId);
  // Archive Factur-X d'un compte restreint : ses seules factures.
  const perimetre = await perimetreDeSession(session!, tenantId);
  const factures = filtrerParLogement(
    perimetre,
    await new DrizzleFactureRepository().listerParMois(
      tenantId,
      premier,
      dernier,
      zoneId,
    ),
  );
  const emises = factures.filter((facture) => facture.statut === "emise" || facture.statut === "payee");
  if (emises.length === 0) {
    return new Response(tApi.aucuneFactureEmiseMois, { status: 404 });
  }

  const [tenant, fiscal, logements] = await Promise.all([
    new DrizzleTenantRepository().trouver(tenantId),
    new ObtenirParametresFiscaux(new DrizzleParametresFiscauxRepository()).executer(tenantId),
    filtrerParPerimetre(
      perimetre,
      await new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
    ),
  ]);
  const adresseLogement = new Map(logements.map((logement) => [logement.id, logement.adresse]));
  const mediation = mentionMediation(
    mediateurDepuisEnv({
      nom: env.MEDIATEUR_NOM,
      url: env.MEDIATEUR_URL,
      adresse: env.MEDIATEUR_ADRESSE,
    }),
  );

  const fichiers = emises.map((facture) => ({
    nom: nomFichierSur(facture.numero, facture.id),
    contenu: genererFacturXXml(facture, {
      vendeurNom: tenant?.nom ?? "LCD Parc",
      vendeurAdresse: tenant?.adresse ?? adresseLogement.get(facture.logementId) ?? null,
      vendeurSiren: tenant?.siren ?? null,
      tauxTvaBp: fiscal.tauxTvaBp,
      mentionsLegales: fiscal.mentionsLegales ?? tenant?.mentionsLegales ?? null,
      mediation,
    }),
  }));
  const archive = creerZip(fichiers);
  const corps = new ArrayBuffer(archive.byteLength);
  new Uint8Array(corps).set(archive);

  return new Response(corps, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="factur-x-${mois}.zip"`,
      "Cache-Control": "private, no-store",
      "X-Factures": String(emises.length),
    },
  });
};
