import { createHash } from "node:crypto";
import { ajouterJours } from "@/domain/calendrier";
import {
  appliquerBuffer,
  exclureFlux,
} from "@/domain/disponibilite-canal";
import { genererCalendrierIcs } from "@/domain/ics-export";
import { jourParis } from "@/lib/date-paris";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleCanalRepository } from "@/infrastructure/db/repositories/canal-repository";
import { DrizzleFluxIcsRepository } from "@/infrastructure/db/repositories/flux-ics-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { verifierTokenCalendrier } from "@/lib/calendrier-token";
import { moduleFermePour } from "@/lib/server/modules-tenant";
import { langueRequete } from "@/lib/server/langue";
import { traductionsPlanning } from "@/lib/i18n-planning";
import { formaterMessage as tf } from "@/lib/i18n/message";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url, request } = event;
  const langue = langueRequete(event);
  const t = traductionsPlanning(langue);
  const logementId = params.logementId;
  const token = url.searchParams.get("t") ?? "";
  const payload = verifierTokenCalendrier(token);
  if (!payload || payload.logementId !== logementId) {
    return new Response(t.calLienInvalide, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // SC-011 : le module « Distribution » fermé coupe l'export iCal vers les
  // plateformes. Le jeton reste valide, mais le flux n'est plus servi : les
  // plateformes cessent de tirer un calendrier d'un espace qui ne distribue
  // plus. Un lien rétabli repart au premier chargement suivant.
  if (await moduleFermePour(payload.tenantId, "distribution")) {
    return new Response(t.calFluxDesactive, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const logement = await new DrizzleLogementRepository().trouverParId(
    payload.tenantId,
    logementId,
  );
  if (!logement) {
    return new Response(t.calLogementIntrouvable, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let bufferJours = 0;
  let nomCanal = "";
  let fluxCibleId: string | null = null;
  let canalMisAJour: Date | null = null;
  if (payload.canalId) {
    const canal = await new DrizzleCanalRepository().trouverParId(
      payload.tenantId,
      payload.canalId,
    );
    if (
      !canal ||
      canal.logementId !== logementId ||
      !canal.actif ||
      !canal.exportActif
    ) {
      return new Response(t.calCanalIntrouvable, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }
    bufferJours = canal.bufferJours;
    nomCanal = ` — ${canal.libelle}`;
    canalMisAJour = canal.updatedAt;
    const fluxCanal = (
      await new DrizzleFluxIcsRepository().listerParLogement(
        payload.tenantId,
        logementId,
      )
    ).find((entree) => entree.canalId === payload.canalId);
    fluxCibleId = fluxCanal?.id ?? null;
  }

  // FR-026 : export borné à la fenêtre utile du calendrier (12 mois passés,
  // 24 mois à venir) plutôt que tout l'historique du tenant.
  const horizonDebut = ajouterJours(jourParis(), -365);
  const horizonFin = ajouterJours(jourParis(), 730);
  const [reservations, blocages, tenant] = await Promise.all([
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
    new DrizzleTenantRepository().trouver(payload.tenantId),
  ]);

  const reservationsLogement = exclureFlux(
    reservations.filter(
      (reservation) =>
        reservation.logementId === logementId &&
        reservation.statut !== "annulee",
    ),
    fluxCibleId,
  );
  const blocagesLogement = exclureFlux(
    blocages.filter((blocage) => blocage.logementId === logementId),
    fluxCibleId,
  );

  const debutSuspension = jourParis();
  const evenementsBruts = [
    // Ferme le flux ICS pendant un arrêt commercial global, en plus du
    // blocage de la réservation directe et de la poussée ARI.
    ...(tenant?.ventesSuspendues
      ? [
          {
            uid: `suspension-${logementId}@lcd-parc`,
            debut: debutSuspension,
            fin: ajouterJours(debutSuspension, 730),
            titre: t.calVentesSuspendues,
            description: tenant.ventesSuspenduesMotif
              ? tf(t.calMotif, { motif: tenant.ventesSuspenduesMotif }, langue)
              : t.calArretCommercialGlobal,
            statut: "TENTATIVE" as const,
          },
        ]
      : []),
    ...reservationsLogement.map((reservation) => ({
      uid: `resa-${reservation.id}@lcd-parc`,
      debut: reservation.debut,
      fin: reservation.fin,
      titre: tf(t.calReservation, { ref: reservation.ref }, langue),
      description: reservation.source
        ? tf(t.calSource, { source: reservation.source }, langue)
        : null,
      statut: "CONFIRMED" as const,
    })),
    ...blocagesLogement.map((blocage) => ({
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
  const evenements = appliquerBuffer(evenementsBruts, bufferJours);

  const dates = [
    ...reservationsLogement.map((reservation) => reservation.updatedAt),
    ...blocagesLogement.map((blocage) => blocage.updatedAt),
    ...(canalMisAJour ? [canalMisAJour] : []),
  ];
  const derniereModification =
    dates.length > 0
      ? new Date(Math.max(...dates.map((date) => date.getTime())))
      : null;

  // ETag stable : il ne dépend pas du DTSTAMP (qui change à chaque rendu).
  const etag = `"${createHash("sha256")
    .update(
      JSON.stringify({ nom: `${logement.nom}${nomCanal}`, evenements }),
    )
    .digest("base64url")
    .slice(0, 32)}"`;

  if (
    request.headers
      .get("if-none-match")
      ?.split(",")
      .some((valeur) => valeur.trim().replace(/^W\//u, "") === etag)
  ) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=60, must-revalidate",
      },
    });
  }

  const ics = genererCalendrierIcs(
    `${logement.nom}${nomCanal}`,
    evenements,
    derniereModification ?? undefined,
  );
  const nomFichier = `lcd-${logement.code.replace(/[^a-zA-Z0-9_-]/gu, "-")}.ics`;

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${nomFichier}"`,
      "Content-Language": langue,
      "Cache-Control": "private, max-age=60, must-revalidate",
      ETag: etag,
      ...(derniereModification
        ? { "Last-Modified": derniereModification.toUTCString() }
        : {}),
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    },
  });
};
