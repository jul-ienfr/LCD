import { describe, expect, it, vi } from "vitest";
import {
  CommanderHa,
  type CommandesHaJournal,
  type PortHa,
} from "@/application/services/commander-ha";
import { CAPACITES_PAR_DEFAUT, chargerCapacites } from "@/domain/ha/capacites";
import type { DroitHa } from "@/domain/ha/droits";

/**
 * CommanderHa — bords de vérification (couverture 100 %, spec 008).
 */

const TENANT = "t1";
const LOGEMENT = "l1";
const BOX = "box-1";
const MAINTENANT = "2026-12-12T12:00:00.000Z";

const droits: DroitHa[] = [
  { profil: "gestionnaire", niveau: "action", capacite: "consigne_clim", cible: "clim_salon" },
  { profil: "gestionnaire", niveau: "action", capacite: "lumieres", cible: "hall" },
  { profil: "gestionnaire", niveau: "action", capacite: "ouvrir_porte", cible: "hall" },
  { profil: "gestionnaire", niveau: "action", capacite: "scenario", cible: "scene_arrivee" },
  { profil: "gestionnaire", niveau: "action", capacite: "mode_ambiance", cible: "scene_arrivee" },
  { profil: "gestionnaire", niveau: "action", capacite: "consigne_libre", cible: "clim_salon" },
];

const demande = {
  tenantId: TENANT,
  logementId: LOGEMENT,
  boxId: BOX,
  capacite: "consigne_clim",
  cible: "clim_salon",
  valeur: 22,
  acteur: "[EMAIL_29]",
  profil: "gestionnaire" as const,
  maintenant: MAINTENANT,
};

function fauxJournal(overrides: Partial<CommandesHaJournal> = {}): CommandesHaJournal {
  return {
    trouverParRef: vi.fn().mockResolvedValue(null),
    enregistrer: vi.fn().mockResolvedValue(undefined),
    compterDepuis: vi.fn().mockResolvedValue(0),
    ...overrides,
  };
}

function fauxBox(lire: () => Promise<Record<string, unknown>>): PortHa {
  return {
    lire: vi.fn().mockImplementation(lire),
    commander: vi.fn().mockResolvedValue(undefined),
  } as unknown as PortHa;
}

function service(options: { journal?: CommandesHaJournal; box: PortHa }) {
  return new CommanderHa({
    droits: { lister: vi.fn().mockResolvedValue(droits) },
    capacites: chargerCapacites(CAPACITES_PAR_DEFAUT),
    journal: options.journal ?? fauxJournal(),
    box: options.box,
    attendre: async () => {},
  });
}

describe("CommanderHa — lecture d'état en échec", () => {
  it("continue sans état avant quand la lecture échoue", async () => {
    const box = fauxBox(async () => {
      throw new Error("box muette");
    });
    const resultat = await service({ box }).executer(demande, "ref-echec-lecture");
    // Sans état comparable, la comparaison générique conclut « inchangé ».
    expect(resultat.outcome).toBe("sans_effet");
  });

  it("lit l'attribut déclaré quand il existe", async () => {
    const box = fauxBox(async () => ({ "clim_salon.temperature": 22 }));
    const resultat = await service({ box }).executer(demande, "ref-attribut");
    expect(resultat.outcome).toBe("performed");
  });

  it("retombe sur la clé nue quand l'attribut manque", async () => {
    const box = fauxBox(async () => ({ clim_salon: 22 }));
    const resultat = await service({ box }).executer(demande, "ref-cle-nue");
    expect(resultat.outcome).toBe("performed");
  });
});

describe("CommanderHa — vérification booléenne", () => {
  it("conclut performed quand un booléen a changé", async () => {
    const valeurs = [false, true];
    const box = fauxBox(async () => ({ "hall.state": valeurs.shift() ?? true }));
    const resultat = await service({ box }).executer(
      { ...demande, capacite: "lumieres", cible: "hall", valeur: true },
      "ref-bool-1",
    );
    expect(resultat.outcome).toBe("performed");
  });

  it("conclut sans_effet quand le booléen n'a pas bougé", async () => {
    const box = fauxBox(async () => ({ "hall.state": true }));
    const resultat = await service({ box }).executer(
      { ...demande, capacite: "lumieres", cible: "hall", valeur: true },
      "ref-bool-2",
    );
    expect(resultat.outcome).toBe("sans_effet");
  });
});

describe("CommanderHa — vérification générique", () => {
  const capacitesGeneriques = new Map([
    ...chargerCapacites(CAPACITES_PAR_DEFAUT),
    [
      "mode_ambiance",
      {
        domaine: "select",
        service: "select_option",
        type: "choix" as const,
        choix: ["soir", "matin"],
        verification: { lecture: "state", delaiS: 1 },
      },
    ],
  ]);

  function serviceGenerique(box: PortHa): CommanderHa {
    return new CommanderHa({
      droits: { lister: vi.fn().mockResolvedValue(droits) },
      capacites: capacitesGeneriques,
      journal: fauxJournal(),
      box,
      attendre: async () => {},
    });
  }

  it("compare des valeurs non numériques par différence", async () => {
    const valeurs = ["soir", "matin"];
    const box = fauxBox(async () => ({ "scene_arrivee.state": valeurs.shift() }));
    const resultat = await serviceGenerique(box).executer(
      { ...demande, capacite: "mode_ambiance", cible: "scene_arrivee", valeur: "matin" },
      "ref-generique-1",
    );
    expect(resultat.outcome).toBe("performed");
  });

  it("conclut sans_effet quand une valeur non numérique n'a pas bougé", async () => {
    const box = fauxBox(async () => ({ "scene_arrivee.state": "soir" }));
    const resultat = await serviceGenerique(box).executer(
      { ...demande, capacite: "mode_ambiance", cible: "scene_arrivee", valeur: "matin" },
      "ref-generique-2",
    );
    expect(resultat.outcome).toBe("sans_effet");
  });
});

describe("CommanderHa — capacité sans vérification", () => {
  it("accepte la commande sans relecture (ouvrir_porte)", async () => {
    const box = fauxBox(async () => ({}));
    const resultat = await service({ box }).executer(
      { ...demande, capacite: "ouvrir_porte", cible: "hall", valeur: true, confirme: true },
      "ref-porte",
    );
    expect(resultat.outcome).toBe("performed");
    expect(resultat.reason).toBe("ok");
  });
});

describe("CommanderHa — délai de vérification", () => {
  it("utilise le délai déclaré par la capacité", async () => {
    const attente = vi.fn().mockResolvedValue(undefined);
    const box = fauxBox(async () => ({ "clim_salon.temperature": 22 }));
    const serviceAvecDelai = new CommanderHa({
      droits: { lister: vi.fn().mockResolvedValue(droits) },
      capacites: chargerCapacites(CAPACITES_PAR_DEFAUT),
      journal: fauxJournal(),
      box,
      attendre: attente,
    });
    await serviceAvecDelai.executer(demande, "ref-delai");
    expect(attente).toHaveBeenCalledWith(10_000);
  });

  it("retombe sur 3 s et une tolérance de 0,5 sans réglage déclaré", async () => {
    const attente = vi.fn().mockResolvedValue(undefined);
    const capacites = new Map([
      ...chargerCapacites(CAPACITES_PAR_DEFAUT),
      [
        "consigne_libre",
        {
          domaine: "climate",
          service: "set_temperature",
          type: "nombre" as const,
          verification: { lecture: "state" },
        },
      ],
    ]);
    const box = fauxBox(async () => ({ "clim_salon.state": 22.4 }));
    const uc = new CommanderHa({
      droits: { lister: vi.fn().mockResolvedValue(droits) },
      capacites,
      journal: fauxJournal(),
      box,
      attendre: attente,
    });
    const resultat = await uc.executer(
      { ...demande, capacite: "consigne_libre", valeur: 22 },
      "ref-delai-defaut",
    );
    expect(attente).toHaveBeenCalledWith(3000);
    // Écart 0,4 ≤ tolérance 0,5 : l'effet est constaté.
    expect(resultat.outcome).toBe("performed");
  });
});