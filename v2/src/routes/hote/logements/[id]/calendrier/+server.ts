import { ajouterJours } from "@/domain/calendrier";
import { genererCalendrierIcs } from "@/domain/ics-export";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { verifierTokenCalendrier } from "@/lib/calendrier-token";
import { jourParis } from "@/lib/date-paris";
import { langueRequete } from "@/lib/server/langue";
import { traductionsPlanning } from "@/lib/i18n-planning";
import { formaterMessage as tf } from "@/lib/i18n/message";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const langue = langueRequete(event);
  const t = traductionsPlanning(langue);
  const token = url.searchParams.get("t") ?? "";
  const payload = verifierTokenCalendrier(token);
  if (!payload || payload.logementId !== params.id) {
    return new Response(t.calLienInvalide, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const logement = await new DrizzleLogementRepository().trouverParId(
    payload.tenantId,
    params.id,
  );
  if (!logement) {
    return new Response(t.calLogementIntrouvable, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // FR-026 : export borné à la fenêtre utile du calendrier (12 mois passés,
  // 24 mois à venir) plutôt que tout l'historique du tenant.
  const horizonDebut = ajouterJours(jourParis(), -365);
  const horizonFin = ajouterJours(jourParis(), 730);
  const [reservations, blocages] = await Promise.all([
    new DrizzleReservationRepository().listerParMois(
      payload.tenantId,
      horizonDebut,
      horizonFin,
    ),
    new DrizzleBlocageRepository().listerParMois(
      payload.tenantId,
      horizonDebut,
      horizonFin,
    ),
  ]);

  const evenements = [
    ...reservations
      .filter(
        (reservation) =>
          reservation.logementId === logement.id &&
          reservation.statut !== "annulee",
      )
      .map((reservation) => ({
        uid: `resa-${reservation.id}@lcd-parc`,
        debut: reservation.debut,
        fin: reservation.fin,
        titre: tf(t.calReservation, { ref: reservation.ref }, langue),
        description: reservation.source
          ? tf(t.calSource, { source: reservation.source }, langue)
          : null,
        statut: "CONFIRMED" as const,
      })),
    ...blocages
      .filter((blocage) => blocage.logementId === logement.id)
      .map((blocage) => ({
        uid: `blocage-${blocage.id}@lcd-parc`,
        debut: blocage.debut,
        fin: blocage.fin,
        titre: t.calIndisponible,
        description: blocage.motif
          ? tf(t.calMotif, { motif: blocage.motif }, langue)
          : tf(t.calRef, { ref: blocage.ref }, langue),
        statut: "TENTATIVE" as const,
      })),
  ].sort((a, b) => a.debut.localeCompare(b.debut));

  const ics = genererCalendrierIcs(logement.nom, evenements);
  const nomFichier = `lcd-${logement.code.replace(/[^a-zA-Z0-9_-]/gu, "-")}.ics`;

  return new Response(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${nomFichier}"`,
      "Content-Language": langue,
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    },
  });
};
