import { fail } from "@sveltejs/kit";
import { ImporterFactureEntrante } from "@/application/use-cases/importer-facture-entrante";
import { ErreurMetier } from "@/domain/erreurs";
import { depenseRapprochable } from "@/domain/facture-entrante";
import { DrizzleDepenseRepository } from "@/infrastructure/db/repositories/depense-repository";
import { DrizzleFacturationElectroniqueRepository } from "@/infrastructure/db/repositories/facturation-electronique-repository";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { traductionsFactures } from "@/lib/i18n-factures";
import { logErreur } from "@/lib/logger";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { langueRequete } from "@/lib/server/langue";
import type { Actions, PageServerLoad } from "./$types";

const ROLES = ["admin", "hote", "comptable"] as const;

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ROLES);
  const tenantId = tenantIdDeSession(session);
  const depot = new DrizzleFacturationElectroniqueRepository();
  const [entrantes, depenses] = await Promise.all([
    depot.listerEntrantes(tenantId).catch(() => []),
    new DrizzleDepenseRepository()
      .lister(tenantId, { du: "2000-01-01", au: "2100-12-31", limite: 1000 })
      .catch(() => []),
  ]);
  return {
    t: traductionsFactures(langueRequete(event)),
    entrantes: entrantes.map((entrante) => ({
      id: entrante.id,
      format: entrante.format,
      numero: entrante.numero,
      fournisseurNom: entrante.fournisseurNom,
      dateEmission: entrante.dateEmission,
      montantTtcCentimes: entrante.montantTtcCentimes,
      statut: entrante.statut,
      depenseId: entrante.depenseId,
      candidats: depenses
        .filter((depense) => depenseRapprochable(entrante, depense))
        .map((depense) => ({
          id: depense.id,
          libelle: depense.libelle,
          dateDepense: depense.dateDepense,
          montantCentimes: depense.montantCentimes,
        })),
    })),
  };
};

export const actions = {
  importer: async (event) => {
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);
    const donnees = await event.request.formData();
    const fichier = donnees.get("fichier");
    if (!(fichier instanceof File) || fichier.size === 0) {
      return fail(400, {
        ok: false,
        message: tf(t.feEntImporterErreur, { raison: t.raisonFichierAbsent }, langue),
      });
    }
    try {
      const xml = await fichier.text();
      const resultat = await new ImporterFactureEntrante(
        new DrizzleFacturationElectroniqueRepository(),
      ).executer({ tenantId, xml });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "facture_entrante.importer",
          cible: resultat.facture.id,
          ref: resultat.facture.numero,
          payload: {
            fournisseur: resultat.facture.fournisseurNom,
            montantTtcCentimes: resultat.facture.montantTtcCentimes,
            creee: resultat.creee,
          },
        }),
      );
      return {
        ok: true,
        message: resultat.creee ? t.feEntImporterOk : t.feEntImporterDoublon,
      };
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        return fail(400, {
          ok: false,
          message: tf(t.feEntImporterErreur, { raison: erreur.message }, langue),
        });
      }
      logErreur("facture_entrante.importer", erreur, { tenantId });
      return fail(500, {
        ok: false,
        message: tf(t.feEntImporterErreur, { raison: t.raisonInattendu }, langue),
      });
    }
  },

  rapprocher: async (event) => {
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);
    const donnees = await event.request.formData();
    const entranteId = texte(donnees, "entranteId");
    const depenseId = texte(donnees, "depenseId");
    const depot = new DrizzleFacturationElectroniqueRepository();
    try {
      const entrante = await depot.trouverEntrante(tenantId, entranteId);
      if (!entrante) {
        return fail(404, {
          ok: false,
          message: tf(
            t.feEntRapprocheErreur,
            { raison: t.raisonFactureIntrouvable },
            langue,
          ),
        });
      }
      const depense = depenseId
        ? await new DrizzleDepenseRepository().trouver(tenantId, depenseId)
        : null;
      if (!depense || !depenseRapprochable(entrante, depense)) {
        return fail(400, {
          ok: false,
          message: tf(
            t.feEntRapprocheErreur,
            { raison: t.raisonDepenseNonCorrespondante },
            langue,
          ),
        });
      }
      const rapprochee = await depot.rapprocherEntrante(
        tenantId,
        entrante.id,
        depense.id,
      );
      if (!rapprochee) {
        return fail(404, {
          ok: false,
          message: tf(
            t.feEntRapprocheErreur,
            { raison: t.raisonFactureIntrouvable },
            langue,
          ),
        });
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "facture_entrante.rapprocher",
          cible: rapprochee.id,
          ref: rapprochee.numero,
          payload: { depenseId: depense.id },
        }),
      );
      return { ok: true, message: t.feEntRapprocheOk };
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        return fail(400, {
          ok: false,
          message: tf(t.feEntRapprocheErreur, { raison: erreur.message }, langue),
        });
      }
      logErreur("facture_entrante.rapprocher", erreur, { tenantId });
      return fail(500, {
        ok: false,
        message: tf(t.feEntRapprocheErreur, { raison: t.raisonInattendu }, langue),
      });
    }
  },
} satisfies Actions;
