import { describe, expect, it } from "vitest";
import { OuvrirFil } from "@/application/use-cases/ouvrir-fil";
import type { FilVoyageur } from "@/domain/fil-voyageur";
import { FilsVoyageurRepositoryMemoire } from "../helpers/fils-voyageur-repository-memoire";

const TENANT = "t-aaaa0001";
const LOGEMENT = "l-bbbb0002";
const RESERVATION = "r-cccc0003";

class DepotSansMiseAJour extends FilsVoyageurRepositoryMemoire {
  override async mettreAJour(): Promise<FilVoyageur | null> {
    return null;
  }
}

describe("OuvrirFil — chemins complémentaires", () => {
  it("complète un fil trouvé par clé externe (email, téléphone, logement, langue)", async () => {
    const depot = new FilsVoyageurRepositoryMemoire();
    const premier = await depot.creer({
      tenantId: TENANT,
      voyageurNom: "Camille Test",
      cleRegroupement: "ext:client-42",
    });
    expect(premier.voyageurEmail).toBeNull();

    const resultat = await new OuvrirFil(depot).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      voyageurNom: "Camille Test",
      voyageurEmail: "camille@example.fr",
      voyageurTelephone: "0612345678",
      externalId: "client-42",
      langue: "en",
    });

    expect(resultat.cree).toBe(false);
    expect(resultat.regroupe).toBe(true);
    expect(resultat.fil.logementId).toBe(LOGEMENT);
    expect(resultat.fil.voyageurEmail).toBe("camille@example.fr");
    expect(resultat.fil.voyageurTelephone).toBe("0612345678");
    expect(resultat.fil.langue).toBe("en");
  });

  it("retrouve un fil par réservation sans rien modifier", async () => {
    const depot = new FilsVoyageurRepositoryMemoire();
    await depot.creer({
      tenantId: TENANT,
      reservationId: RESERVATION,
      voyageurNom: "Camille Test",
      cleRegroupement: "ext:client-7",
    });

    const resultat = await new OuvrirFil(depot).executer({
      tenantId: TENANT,
      reservationId: RESERVATION,
      voyageurNom: "Camille Test",
      externalId: "client-7",
    });

    expect(resultat.cree).toBe(false);
    expect(resultat.regroupe).toBe(true);
    expect(resultat.fil.reservationId).toBe(RESERVATION);
  });

  it("crée un fil sans email ni téléphone grâce à la langue par défaut", async () => {
    const depot = new FilsVoyageurRepositoryMemoire();
    const resultat = await new OuvrirFil(depot).executer({
      tenantId: TENANT,
      voyageurNom: "Camille Test",
      externalId: "client-77",
    });
    expect(resultat.cree).toBe(true);
    expect(resultat.fil.langue).toBe("fr");
    expect(resultat.fil.voyageurEmail).toBeNull();
    expect(resultat.fil.voyageurTelephone).toBeNull();
    expect(resultat.fil.logementId).toBeNull();
  });

  it("échoue si le fil à compléter a disparu entre-temps", async () => {
    const depot = new DepotSansMiseAJour();
    await depot.creer({
      tenantId: TENANT,
      voyageurNom: "Camille Test",
      cleRegroupement: "ext:client-55",
    });

    await expect(
      new OuvrirFil(depot).executer({
        tenantId: TENANT,
        voyageurNom: "Camille Test",
        externalId: "client-55",
        voyageurEmail: "camille@example.fr",
      }),
    ).rejects.toMatchObject({ code: "MESSAGE_INVALIDE" });
  });
});
