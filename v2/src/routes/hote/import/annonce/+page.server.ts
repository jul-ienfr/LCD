import { fail, redirect } from "@sveltejs/kit";
import { ImporterAnnonce } from "@/application/use-cases/importer-annonce";
import { codeDepuisTitre } from "@/domain/import-annonce";
import { ErreurMetier } from "@/domain/erreurs";
import { creerLecteurAnnonceFetch } from "@/infrastructure/adapters/lecteur-annonce-fetch";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleImportAnnonceRepository } from "@/infrastructure/db/repositories/import-annonce-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsImportAnnonce } from "@/lib/i18n-import-annonce";

const ROLES = ["admin", "hote"] as const;

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  requireRole(event, ROLES);
  return {
    langue,
    t: traductionsImportAnnonce(langue),
    importe: event.url.searchParams.get("import") === "ok",
  };
};

export const actions = {
  previsualiser: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsImportAnnonce(langue);
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const url = texte(donnees, "url");
    const contenu = texte(donnees, "contenu");

    try {
      const resultat = await new ImporterAnnonce(
        new DrizzleImportAnnonceRepository(),
        new DrizzleLogementRepository(),
        creerLecteurAnnonceFetch(),
      ).previsualiser({ tenantId, url, contenu });

      return {
        etape: "apercu" as const,
        importId: resultat.importId,
        brouillon: resultat.brouillon,
        nomDefaut: resultat.brouillon.titre ?? "",
        codeDefaut: codeDepuisTitre(resultat.brouillon.titre ?? "logement"),
        repris: resultat.repris,
      };
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { message: error.message });
      }
      logErreur("import.annonce.previsualiser", error, { tenantId });
      return fail(500, { message: t.erreurLecture });
    }
  },

  confirmer: async (event) => {
    const t = traductionsImportAnnonce(langueRequete(event));
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const importId = texte(donnees, "importId");

    let logementId: string;
    try {
      const resultat = await new ImporterAnnonce(
        new DrizzleImportAnnonceRepository(),
        new DrizzleLogementRepository(),
      ).confirmer({
        tenantId,
        importId,
        nom: texte(donnees, "nom"),
        code: texte(donnees, "code"),
        adresse: texte(donnees, "adresse"),
      });

      if (!resultat.dejaValide) {
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: "import.annonce",
            cible: resultat.logement.id,
            ref: resultat.logement.code,
            payload: { importId },
          }),
        );
      }
      logementId = resultat.logement.id;
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { message: error.message });
      }
      logErreur("import.annonce.confirmer", error, { tenantId, importId });
      return fail(500, { message: t.erreurCreation });
    }

    redirect(303, `/hote/onboarding?logement=${logementId}`);
  },
} satisfies Actions;
