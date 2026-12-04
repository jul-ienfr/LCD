/**
 * Recherche globale et périmètre (garde-fous statiques).
 *
 * La recherche est l'écran le plus facile à transformer en fuite : elle
 * interroge onze tables d'un coup. Ces vérifications s'assurent que chaque
 * table rattachée à un logement porte le filtre, et que les deux tables qui
 * n'ont que la réservation passent par une sous-requête bornée.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string =>
  readFileSync(new URL(`../../${chemin}`, import.meta.url), "utf8");

const depot = lire("src/infrastructure/db/repositories/recherche-repository.ts");
const useCase = lire("src/application/use-cases/recherche.ts");
const ecran = lire("src/routes/hote/recherche/+page.server.ts");
const port = lire("src/application/ports/recherche-repository.ts");

describe("recherche — périmètre des logements", () => {
  it("accepte une liste d'autorisation, `null` valant tout le parc", () => {
    expect(port).toContain("logementsAutorises?: readonly string[] | null");
    expect(useCase).toContain("logementsAutorises: readonly string[] | null = null");
  });

  it("un compte restreint sans logement ne trouve rien", () => {
    expect(depot).toContain("if (restreint && ids.length === 0) return [];");
  });

  it("filtre chaque table qui porte directement le logement", () => {
    for (const colonne of [
      "logements.id",
      "reservations.logementId",
      "factures.logementId",
      "missions.logementId",
      "menages.logementId",
      "etatsDesLieux.logementId",
      "tickets.logementId",
      "sinistres.logementId",
      "objetsTrouves.logementId",
    ]) {
      expect(depot, `${colonne} sans filtre`).toContain(
        `dansPerimetre(${colonne})`,
      );
    }
  });

  it("borne les paiements et commandes par leur réservation ou facture", () => {
    expect(depot).toContain("inArray(paiements.reservationId, reservationsAutorisees!)");
    expect(depot).toContain("inArray(paiements.factureId, facturesAutorisees!)");
    expect(depot).toContain(
      "inArray(commandesExtras.reservationId, reservationsAutorisees!)",
    );
  });

  it("l'écran passe le périmètre de la session", () => {
    expect(ecran).toContain("logementsVisibles(perimetre)");
    expect(ecran).toContain("perimetreDeSession(session, tenantId)");
  });
});