/**
 * FR-055 — écran staff de vérification d'identité.
 *
 * L'exploitant contrôle la pièce en présence du voyageur, puis marque la fiche
 * de police correspondante. Aucune copie de pièce n'est reçue ni stockée.
 */
import { isRedirect, redirect } from "@sveltejs/kit";
import { ajouterJours } from "@/domain/calendrier";
import { ErreurMetier } from "@/domain/erreurs";
import {
  compterVerifications,
  STATUTS_VERIFICATION_IDENTITE,
  statutVerificationValide,
  type StatutVerificationIdentite,
} from "@/domain/verification-identite";
import { ExaminerVerificationIdentite } from "@/application/use-cases/examiner-verification-identite";
import { DrizzleVerificationIdentiteRepository } from "@/infrastructure/db/repositories/verification-identite-repository";
import { jourParis } from "@/lib/date-paris";
import { traductionsVerificationsIdentite } from "@/lib/i18n-verifications-identite";
import { logErreur } from "@/lib/logger";
import { logAudit } from "@/lib/server/audit";
import { langueRequete } from "@/lib/server/langue";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function dateValide(valeur: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(valeur) && !Number.isNaN(Date.parse(valeur));
}

function retour(donnees: FormData, suffixe: string): never {
  const du = texte(donnees, "du");
  const au = texte(donnees, "au");
  const statut = texte(donnees, "statut");
  const params = new URLSearchParams();
  if (dateValide(du)) params.set("du", du);
  if (dateValide(au)) params.set("au", au);
  if (statutVerificationValide(statut)) params.set("statut", statut);
  params.set("retour", suffixe);
  redirect(303, `/hote/verifications-identite?${params.toString()}`);
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, [
    "admin",
    "hote",
    "operateur",
  ]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const t = traductionsVerificationsIdentite(langue);
  const aujourdHui = jourParis();

  const duParam = event.url.searchParams.get("du") ?? "";
  const auParam = event.url.searchParams.get("au") ?? "";
  const du = dateValide(duParam) ? duParam : ajouterJours(aujourdHui, -7);
  const au = dateValide(auParam) ? auParam : ajouterJours(aujourdHui, 21);

  const statutParam = event.url.searchParams.get("statut") ?? "";
  const statut: StatutVerificationIdentite | null = statutVerificationValide(
    statutParam,
  )
    ? statutParam
    : null;

  const toutes = await new DrizzleVerificationIdentiteRepository()
    .listerPourVerification(tenantId, { du, au, limite: 500 });
  const fiches = statut
    ? toutes.filter((fiche) => fiche.verificationStatut === statut)
    : toutes;

  const formatDate = (date: string) =>
    new Intl.DateTimeFormat(langue === "fr" ? "fr-FR" : langue, {
      day: "2-digit",
      month: "short",
    }).format(new Date(`${date}T12:00:00Z`));

  const lienFiltre = (valeur: StatutVerificationIdentite | null) => {
    const params = new URLSearchParams({ du, au });
    if (valeur) params.set("statut", valeur);
    return `/hote/verifications-identite?${params.toString()}`;
  };

  return {
    t,
    langue,
    du,
    au,
    statut: statut ?? "",
    statuts: [
      { id: "", libelle: t.tous, href: lienFiltre(null) },
      { id: "non_verifiee", libelle: t.nonVerifiee, href: lienFiltre("non_verifiee") },
      { id: "verifiee", libelle: t.verifiee, href: lienFiltre("verifiee") },
      { id: "refusee", libelle: t.refusee, href: lienFiltre("refusee") },
    ],
    comptes: compterVerifications(toutes),
    fiches: fiches.map((fiche) => ({
      id: fiche.id,
      voyageur: `${fiche.prenoms} ${fiche.nom}`,
      reservation: fiche.reservationRef,
      clientNom: fiche.clientNom,
      logement: fiche.logementNom,
      sejour: `${formatDate(fiche.debut)} → ${formatDate(fiche.fin)}`,
      statut: fiche.verificationStatut,
      statutLibelle:
        fiche.verificationStatut === "verifiee"
          ? t.verifiee
          : fiche.verificationStatut === "refusee"
            ? t.refusee
            : t.nonVerifiee,
      motifRefus: fiche.motifRefus,
      verifieLe: fiche.verifieLe
        ? new Intl.DateTimeFormat(langue === "fr" ? "fr-FR" : langue, {
            dateStyle: "short",
            timeStyle: "short",
          }).format(fiche.verifieLe)
        : null,
    })),
    statutsDisponibles: STATUTS_VERIFICATION_IDENTITE,
    ok: event.url.searchParams.get("retour"),
    retour: "/hote",
  };
};

export const actions = {
  verifier: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const ficheId = texte(donnees, "ficheId");

    try {
      const fiche = await new ExaminerVerificationIdentite(
        new DrizzleVerificationIdentiteRepository(),
      ).executer({
        tenantId,
        ficheId,
        statut: "verifiee",
        verifiePar: session.user.id,
      });
      await logAudit(event, {
        action: "verification_identite.verifier",
        cible: fiche.id,
        ref: fiche.ref,
        payload: { reservationId: fiche.reservationId },
      });
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("hote.verifications_identite.verifier", error, {
          tenantId,
          ficheId,
        });
      }
      retour(donnees, "erreur");
    }
    retour(donnees, "verifiee");
  },

  refuser: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const ficheId = texte(donnees, "ficheId");
    const motifRefus = texte(donnees, "motifRefus");

    try {
      const fiche = await new ExaminerVerificationIdentite(
        new DrizzleVerificationIdentiteRepository(),
      ).executer({
        tenantId,
        ficheId,
        statut: "refusee",
        motifRefus,
        verifiePar: session.user.id,
      });
      await logAudit(event, {
        action: "verification_identite.refuser",
        cible: fiche.id,
        ref: fiche.ref,
        payload: {
          reservationId: fiche.reservationId,
          motifRefus: fiche.motifRefus,
        },
      });
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("hote.verifications_identite.refuser", error, {
          tenantId,
          ficheId,
        });
      }
      retour(donnees, "erreur");
    }
    retour(donnees, "refusee");
  },
} satisfies Actions;
