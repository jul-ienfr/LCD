/**
 * Ouverture de porte : la confirmation doit ARRIVER jusqu'à la box.
 *
 * Défaut corrigé : `commander` ne transmettait jamais `confirme`. L'intégration
 * HA exige `confirme: true` pour `ouvrir_porte` et refusait donc toute
 * ouverture — avec un motif `confirmation_requise` que LCD traduisait en
 * « refusé », sans que personne puisse deviner pourquoi.
 *
 * Ce test vérifie le transport, pas la politique : le service ne décide pas
 * si la confirmation est légitime, il la porte.
 */

import { describe, expect, it, vi } from "vitest";

import {
  CommanderHa,
  type CommandesHaJournal,
  type PortHa,
} from "@/application/services/commander-ha";
import { CAPACITES_PAR_DEFAUT, chargerCapacites } from "@/domain/ha/capacites";
import type { DroitHa } from "@/domain/ha/droits";

const droits: DroitHa[] = [
  {
    profil: "voyageur",
    niveau: "action",
    capacite: "ouvrir_porte",
    cible: "hall",
  },
];

const sejour = {
  reservation: { debut: "2026-12-10", fin: "2026-12-17", statut: "confirmee" },
};

function journal(): CommandesHaJournal {
  return {
    trouverParRef: vi.fn().mockResolvedValue(null),
    enregistrer: vi.fn().mockResolvedValue(undefined),
    compterDepuis: vi.fn().mockResolvedValue(0),
  };
}

function box() {
  const port = {
    lire: vi.fn().mockResolvedValue({ "hall.state": "on" }),
    commander: vi.fn().mockResolvedValue(undefined),
  };
  return port as unknown as PortHa & { commander: ReturnType<typeof vi.fn> };
}

function service(port: PortHa) {
  return new CommanderHa({
    droits: { lister: vi.fn().mockResolvedValue(droits) },
    capacites: chargerCapacites(CAPACITES_PAR_DEFAUT),
    journal: journal(),
    box: port,
    attendre: async () => {},
  });
}

const demande = {
  tenantId: "t1",
  logementId: "l1",
  boxId: "box-1",
  capacite: "ouvrir_porte",
  cible: "hall",
  valeur: true,
  acteur: "voyageur:resa-1",
  profil: "voyageur" as const,
  maintenant: "2026-12-12T12:00:00.000Z",
  sejour,
};

describe("CommanderHa — transport de la confirmation", () => {
  it("transmet `confirme: true` à la box", async () => {
    const port = box();
    await service(port).executer({ ...demande, confirme: true }, "ref-p1");
    expect(port.commander).toHaveBeenCalledTimes(1);
    expect(port.commander.mock.calls[0]?.[0]).toMatchObject({
      cible: "hall",
      confirme: true,
    });
  });

  it("transmet `false` quand la confirmation manque", async () => {
    const port = box();
    await service(port).executer(demande, "ref-p2");
    // Le service NE décide pas d'ouvrir : il envoie la valeur telle quelle.
    // C'est la box qui refuse, et c'est voulu — deux contrôles valent mieux
    // qu'un seul, à condition que le second soit atteignable.
    expect(port.commander.mock.calls[0]?.[0]).toMatchObject({
      confirme: false,
    });
  });
});
