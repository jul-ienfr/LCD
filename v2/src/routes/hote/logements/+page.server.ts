import { fail } from "@sveltejs/kit";
import { CreerLogement } from "@/application/use-cases/creer-logement";
import { ErreurMetier } from "@/domain/erreurs";
import { exigerPorteeTenant, filtrerParPerimetre } from "@/domain/perimetre";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import { traductionsLogements } from "@/lib/i18n-logements";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const tous = event.url.searchParams.get("tous") === "1";
  // Périmètre : un compte restreint ne voit que ses logements. La liste est
  // filtrée après lecture, jamais élargie par un paramètre d'URL.
  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(
    perimetre,
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  ).filter((logement) => tous || logement.statut !== "archive");

  return {
    langue: langueRequete(event),
    tenantId,
    tous,
    // Un compte restreint ne crée pas de logement : le serveur le refuse, et
    // l'écran ne doit pas proposer un formulaire qui échouera.
    peutCreer: perimetre.toutLeTenant,
    logements: logements.map((logement) => ({
      id: logement.id,
      code: logement.code,
      nom: logement.nom,
      adresse: logement.adresse ?? null,
      statut: logement.statut,
      publication: logement.publication,
      coproVerifiee: logement.coproVerifiee,
    })),
  };
};

export const actions = {
  creer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const code = String(donnees.get("code") ?? "");
    const nom = String(donnees.get("nom") ?? "");
    const adresse = String(donnees.get("adresse") ?? "");

    try {
      // Un compte restreint ne crée pas de logement : il ne le verrait pas.
      exigerPorteeTenant(await perimetreDeSession(session, tenantId));
      const logement = await new CreerLogement(
        new DrizzleLogementRepository(),
      ).executer({ tenantId, code, nom, adresse });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.creer",
          cible: logement.id,
          ref: logement.code,
          payload: { code: logement.code, nom: logement.nom },
        }),
      );
      const t = traductionsLogements(langueRequete(event));
      return {
        ok: true,
        message: t.cree(logement.code),
        code: "",
        nom: "",
        adresse: "",
      };
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message, code, nom, adresse });
      }
      logErreur("logements.creer", error, { tenantId });
      return fail(500, {
        ok: false,
        message: "Erreur inattendue. Réessayez.",
        code,
        nom,
        adresse,
      });
    }
  },
} satisfies Actions;
