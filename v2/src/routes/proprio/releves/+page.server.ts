/**
 * T511 — Écran `/proprio/releves` : liste des relevés archivés.
 *
 * Un propriétaire voit uniquement ses relevés ; les rôles staff
 * (admin/hote) voient tous les relevés du tenant. Chaque relevé est
 * téléchargeable en PDF via `/api/proprio/releves/[id]`.
 */
import { fail, isRedirect, redirect } from "@sveltejs/kit";
import { libellePeriodeReleve } from "@/infrastructure/adapters/pdf-releve-mapping";
import { DrizzleRelevesProprietairesRepository } from "@/infrastructure/db/repositories/releves-repository";
import { DrizzleLitigesRelevesRepository } from "@/infrastructure/db/repositories/litiges-releves-repository";
import {
  LIBELLES_MOTIF_LITIGE,
  LIBELLES_STATUT_LITIGE,
  MOTIFS_LITIGE,
  validerLitige,
} from "@/domain/litige-releve";
import { ErreurMetier } from "@/domain/erreurs";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { formaterEuros } from "@/lib/format";
import { logErreur } from "@/lib/logger";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsProprioReleves } from "@/lib/i18n-proprio-releves";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const tNav = traductionsNavigation(langue);
  const t = traductionsProprioReleves(langue);
  const session = requireRole(event, ["proprietaire", "admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const estProprietaire = session.user.role === "proprietaire";

  const repository = new DrizzleRelevesProprietairesRepository();
  const litigesRepo = new DrizzleLitigesRelevesRepository();
  const [releves, litiges] = await Promise.all([
    estProprietaire
      ? repository.listerParProprietaire(tenantId, session.user.id)
      : repository.listerParTenant(tenantId),
    estProprietaire
      ? litigesRepo.listerParProprietaire(tenantId, session.user.id)
      : litigesRepo.listerParTenant(tenantId),
  ]);
  const litigeParReleve = new Map(
    litiges.map((litige) => [litige.releveId, litige]),
  );

  return { tNav,
    t,
    langue,
    nom: session.user.name,
    estProprietaire,
    ok: event.url.searchParams.get("ok"),
    motifs: MOTIFS_LITIGE.map((motif) => ({
      id: motif,
      libelle: t.motifs[motif] ?? LIBELLES_MOTIF_LITIGE[motif],
    })),
    releves: releves.map((releve) => {
      const litige = litigeParReleve.get(releve.id);
      return {
        id: releve.id,
        periodeLabel: libellePeriodeReleve(releve.moisDebut, releve.moisFin),
        periode: releve.periode,
        proprietaireNom: releve.proprietaireNom,
        genereLe: releve.genereAt.slice(0, 10),
        ca: formaterEuros(releve.totalCaCentimes),
        commission: formaterEuros(releve.totalCommissionCentimes),
        charges: formaterEuros(releve.totalChargesCentimes),
        net: formaterEuros(releve.totalNetCentimes),
        netNegatif: releve.totalNetCentimes < 0,
        litige: litige
          ? {
              statut: litige.statut,
              statutLabel: t.statutsLitige[litige.statut] ?? LIBELLES_STATUT_LITIGE[litige.statut],
              motif: t.motifs[litige.motif] ?? LIBELLES_MOTIF_LITIGE[litige.motif],
              description: litige.description,
              resolution: litige.resolution,
            }
          : null,
      };
    }),
  };
};

export const actions: Actions = {
  contester: async (event) => {
    const session = requireRole(event, ["proprietaire"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const releveId = String(donnees.get("releveId") ?? "").trim();

    try {
      const releve =
        await new DrizzleRelevesProprietairesRepository().trouverParId(
          tenantId,
          releveId,
        );
      // Un propriétaire ne conteste que son propre relevé ; le contrôle est
      // refait ici, jamais déduit du formulaire.
      if (!releve || releve.proprietaireId !== session.user.id) {
        return fail(404, { code: "erreurIntrouvable" as const });
      }

      const valide = validerLitige({
        motif: String(donnees.get("motif") ?? ""),
        description: String(donnees.get("description") ?? ""),
      });
      const litige = await new DrizzleLitigesRelevesRepository().creer({
        tenantId,
        releveId,
        proprietaireId: session.user.id,
        motif: valide.motif,
        description: valide.description,
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "releve.contester",
          cible: releveId,
          ref: litige.id,
          payload: { motif: valide.motif },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return fail(400, { code: "metier" as const, message: error.message });
      }
      logErreur("releve.contester", error, { tenantId, releveId });
      return fail(500, { code: "erreurEnregistrement" as const });
    }

    redirect(303, "/proprio/releves?ok=litige");
  },
};
