/**
 * Révocation immédiate des droits HA (spec 008, T039 / FR-023).
 *
 * La revocation doit couper l'action au coup suivant, en moins de 10 s. Le
 * service relit les droits a CHAQUE commande : aucun cache de droits entre
 * deux requetes. Le test mesure l'ecart reel, pas une deduction.
 */

import { describe, expect, it, vi } from "vitest";

import { CommanderHa } from "@/application/services/commander-ha";
import { chargerCapacites, CAPACITES_PAR_DEFAUT } from "@/domain/ha/capacites";
import { appliquerRetraits, droitsParDefaut } from "@/domain/ha/droits";

const TENANT = "tenant-1";
const LOGEMENT = "log-1";

describe("révocation d'un droit HA", () => {
  it("refuse l'action au coup suivant, mesurée sous 10 s", async () => {
    let droits = droitsParDefaut(LOGEMENT);
    const journal = {
      trouverParRef: vi.fn(async () => null),
      enregistrer: vi.fn(async () => {}),
      compterDepuis: vi.fn(async () => 0),
    };
    const box = {
      lire: vi.fn(async () => ({ clim_salon: 22 })),
      commander: vi.fn(async () => {}),
    };

    const service = new CommanderHa({
      droits: {
        lister: async () => droits,
      },
      capacites: chargerCapacites(CAPACITES_PAR_DEFAUT),
      journal,
      box,
      attendre: async () => {},
    });

    const demande = {
      tenantId: TENANT,
      logementId: LOGEMENT,
      boxId: "box-a",
      capacite: "consigne_clim",
      cible: "clim_salon",
      valeur: 22,
      acteur: "gerante@test",
      profil: "gestionnaire" as const,
      maintenant: "2026-12-04T12:00:00.000Z",
      sejour: null,
    };

    const premier = await service.executer(demande, "ref-1");
    expect(premier.outcome).toBe("performed");
    expect(box.commander).toHaveBeenCalledTimes(1);

    // Le droit est retiré (ligne `actif = false`, donc absent de la liste
    // effective) entre les deux commandes.
    droits = appliquerRetraits(droits, [
      { capacite: "consigne_clim", cible: "clim_salon" },
    ]);

    const debut = performance.now();
    const second = await service.executer(demande, "ref-2");
    const dureeMs = performance.now() - debut;

    expect(second.outcome).toBe("refused");
    expect(second.reason).toBe("non_autorise");
    expect(box.commander).toHaveBeenCalledTimes(1);
    expect(dureeMs).toBeLessThan(10_000);
  });
});
