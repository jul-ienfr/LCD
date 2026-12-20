import { fail, isRedirect, redirect } from "@sveltejs/kit";
import {
  CANAUX_FIL_INTERNE,
  LIBELLES_CANAL_FIL,
  SUJET_FIL_MAX,
  canalFilValide,
} from "@/domain/fil-interne";
import { ErreurMetier } from "@/domain/erreurs";
import { GererFilsInternes } from "@/application/use-cases/fils-internes";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleFilsInternesRepository } from "@/infrastructure/db/repositories/fils-internes-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { traductionsCommunication } from "@/lib/i18n-communication";
import {
  exigerGestionLogement,
  exigerPorteeTenant,
  filtrerParPerimetre,
} from "@/domain/perimetre";
import { logErreur } from "@/lib/logger";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsFils } from "@/lib/i18n-fils";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const tNav = traductionsNavigation(langueRequete(event));
  const session = requireRole(event, ["admin", "hote", "operateur"]);
  const tenantId = tenantIdDeSession(session);
  const canalDemande = event.url.searchParams.get("canal") ?? "";
  const canal = canalFilValide(canalDemande) ? canalDemande : undefined;
  const repo = new DrizzleFilsInternesRepository();
  const perimetre = await perimetreDeSession(session, tenantId);
  const [fils, logements] = await Promise.all([
    repo.lister(tenantId, canal),
    filtrerParPerimetre(
      perimetre,
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
  ]);

  const ids = new Set(logements.map((logement) => logement.id));
  const filsVisibles = perimetre.toutLeTenant
    ? fils
    : fils.filter(
        (fil) => fil.logementId !== null && ids.has(fil.logementId),
      );

  return { tNav,
    t: traductionsCommunication(langueRequete(event)),
    langue: langueRequete(event),
    fils: filsVisibles.map((fil) => ({
      ...fil,
      canalLibelle: LIBELLES_CANAL_FIL[fil.canal],
    })),
    logements: logements.map((logement) => ({
      id: logement.id,
      nom: logement.nom,
    })),
    canaux: CANAUX_FIL_INTERNE.map((valeur) => ({
      valeur,
      libelle: LIBELLES_CANAL_FIL[valeur],
    })),
    canal: canal ?? null,
    sujetMax: SUJET_FIL_MAX,
    ok: event.url.searchParams.get("ok"),
  };
};

export const actions = {
  creer: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    try {
      // Un fil rattaché à un logement exige le droit de le gérer ; un fil
      // commun à l'espace reste réservé aux comptes qui gèrent tout le parc.
      const logementCible = String(donnees.get("logementId") ?? "") || null;
      if (logementCible) {
        exigerGestionLogement(
          await perimetreDeSession(session, tenantId),
          logementCible,
        );
      } else {
        exigerPorteeTenant(await perimetreDeSession(session, tenantId));
      }
      const fil = await new GererFilsInternes(
        new DrizzleFilsInternesRepository(),
        new DrizzleLogementRepository(),
      ).creer({
        tenantId,
        logementId: logementCible,
        canal: String(donnees.get("canal") ?? ""),
        sujet: String(donnees.get("sujet") ?? ""),
        auteurEmail: session.user.email ?? "inconnu",
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email ?? "inconnu",
          action: "fil.creer",
          cible: fil.id,
          ref: fil.sujet,
          payload: { canal: fil.canal, logementId: fil.logementId },
        }),
      );

      redirect(303, `/hote/fils/${fil.id}`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("fils.creer", error, { tenantId });
      return fail(500, {
        ok: false,
        message: traductionsFils(langueRequete(event)).erreurCreationFil,
      });
    }
  },
} satisfies Actions;
