/**
 * Fidélisation simple : un client est identifié par son e-mail. La LTV est la
 * valeur observée sur la fenêtre chargée, jamais une projection inventée.
 */
import { statutCompteDansStatistiques } from "./statistiques";

export interface ResumeFidelisation {
  clientsTotal: number;
  clientsRecurrents: number;
  tauxRecurrence: number | null;
  caTotalCentimes: number;
  /** CA moyen par client ; `null` sans client. */
  ltvMoyenneCentimes: number | null;
  caRecurrentsCentimes: number;
  /** Part du CA portée par les clients revenus au moins deux fois. */
  partCaRecurrents: number | null;
  /** CA moyen d'un client récurrent ; `null` sans récurrent. */
  ltvRecurrentsCentimes: number | null;
}

export function resumerFidelisation(
  reservations: readonly {
    clientEmail?: string | null;
    montantCentimes: number;
    statut: string;
  }[],
): ResumeFidelisation {
  const parClient = new Map<string, { sejours: number; caCentimes: number }>();
  for (const reservation of reservations) {
    if (!statutCompteDansStatistiques(reservation.statut)) continue;
    const email = reservation.clientEmail?.trim().toLowerCase();
    if (!email) continue;
    const client = parClient.get(email) ?? { sejours: 0, caCentimes: 0 };
    client.sejours += 1;
    client.caCentimes += Math.max(0, reservation.montantCentimes);
    parClient.set(email, client);
  }

  const clients = [...parClient.values()];
  const recurrents = clients.filter((client) => client.sejours >= 2);
  const caTotalCentimes = clients.reduce(
    (total, client) => total + client.caCentimes,
    0,
  );
  const caRecurrentsCentimes = recurrents.reduce(
    (total, client) => total + client.caCentimes,
    0,
  );

  return {
    clientsTotal: clients.length,
    clientsRecurrents: recurrents.length,
    tauxRecurrence:
      clients.length > 0 ? recurrents.length / clients.length : null,
    caTotalCentimes,
    ltvMoyenneCentimes:
      clients.length > 0
        ? Math.round(caTotalCentimes / clients.length)
        : null,
    caRecurrentsCentimes,
    partCaRecurrents:
      caTotalCentimes > 0 ? caRecurrentsCentimes / caTotalCentimes : null,
    ltvRecurrentsCentimes:
      recurrents.length > 0
        ? Math.round(caRecurrentsCentimes / recurrents.length)
        : null,
  };
}