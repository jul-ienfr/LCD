import { isRedirect, redirect } from "@sveltejs/kit";
import { EnregistrerParametresFacturation } from "@/application/use-cases/enregistrer-parametres-facturation";
import { MettreAJourEntite } from "@/application/use-cases/mettre-a-jour-entite";
import {
  LIBELLES_NATURE,
  LIBELLES_REGIME,
  LIBELLES_TVA,
  NATURES_ENTITE,
  REGIMES_ENTITE,
  TVA_ENTITE,
} from "@/domain/entite";
import { ErreurMetier } from "@/domain/erreurs";
import { FORMATS_ELECTRONIQUES } from "@/domain/facturation-electronique";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleFacturationElectroniqueRepository } from "@/infrastructure/db/repositories/facturation-electronique-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { traductionsEntite } from "@/lib/i18n-entite";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { echecSaisie } from "@/lib/server/saisie";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin"]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const t = traductionsEntite(langue);
  const tenant = await new DrizzleTenantRepository().trouver(tenantId);
  const parametres = await new DrizzleFacturationElectroniqueRepository()
    .trouverParametres(tenantId)
    .catch(() => null);
  const erreurFacturation = event.url.searchParams.get("facturationErreur");

  return {
    t,
    tenant,
    natures: NATURES_ENTITE.map((valeur) => ({ valeur, libelle: LIBELLES_NATURE[valeur] })),
    regimes: REGIMES_ENTITE.map((valeur) => ({ valeur, libelle: LIBELLES_REGIME[valeur] })),
    tvas: TVA_ENTITE.map((valeur) => ({ valeur, libelle: LIBELLES_TVA[valeur] })),
    ok: event.url.searchParams.get("ok") === "1",
    erreur: event.url.searchParams.get("erreur"),
    formatsDisponibles: FORMATS_ELECTRONIQUES.map((valeur) => ({ valeur })),
    facturation: {
      pays: parametres?.pays ?? "FR",
      formats: parametres?.formats ?? ["factur-x"],
    },
    facturationOk: event.url.searchParams.get("facturationOk") === "1",
    erreurFacturationTexte: erreurFacturation
      ? tf(t.feParamErreur, { raison: erreurFacturation }, langue)
      : null,
  };
};

export const actions = {
  enregistrer: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    try {
      const entite = await new MettreAJourEntite(
        new DrizzleTenantRepository(),
      ).executer({
        tenantId,
        nom: texte(donnees, "nom"),
        nature: texte(donnees, "nature"),
        regime: texte(donnees, "regime"),
        tva: texte(donnees, "tva"),
        siren: texte(donnees, "siren"),
        adresse: texte(donnees, "adresse"),
        mentionsLegales: texte(donnees, "mentionsLegales"),
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "entite.mettre_a_jour",
          cible: entite.id,
          payload: {
            nature: entite.nature,
            regime: entite.regime,
            tva: entite.tva,
            siren: entite.siren,
          },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("entite.enregistrer", error, { tenantId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(303, "/hote/entite?ok=1");
  },

  facturation: async (event) => {
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const pays = String(donnees.get("pays") ?? "");
    const formats = donnees.getAll("formats").map((valeur) => String(valeur));

    try {
      const params = await new EnregistrerParametresFacturation(
        new DrizzleFacturationElectroniqueRepository(),
      ).executer({ tenantId, pays, formats });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "facturation.parametres",
          cible: tenantId,
          payload: { pays: params.pays, formats: params.formats },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        redirect(
          303,
          `/hote/entite?facturationErreur=${encodeURIComponent(error.message)}`,
        );
      }
      logErreur("entite.facturation", error, { tenantId });
      redirect(303, "/hote/entite?facturationErreur=inattendu");
    }

    redirect(303, "/hote/entite?facturationOk=1");
  },
} satisfies Actions;
