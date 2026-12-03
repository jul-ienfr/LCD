/**
 * Tests du service de commande HA (spec 008, T014-T019).
 *
 * Ce que ces tests prouvent, et qu'un test d'intégration ne prouverait pas :
 *
 * - le droit est vérifié AVANT tout appel réseau (compteur du faux port) ;
 * - la fenêtre du voyageur est appliquée au niveau du service ;
 * - une valeur hors bornes ne part jamais ;
 * - une commande acceptée sans effet est marquée `sans_effet`, jamais
 *   `performed` ;
 * - un `ref` rejoué ne produit pas de second appel.
 */

import { describe, expect, it, vi } from "vitest";

import {
  CommanderHa,
  type CommandesHaJournal,
  type PortHa,
} from "@/application/services/commander-ha";
import { CAPACITES_PAR_DEFAUT, chargerCapacites } from "@/domain/ha/capacites";
import type { DroitHa } from "@/domain/ha/droits";

const TENANT = "t1";
const LOGEMENT = "l1";
const BOX = "box-1";
const MAINTENANT = "2026-12-12T12:00:00.000Z";

const sejourEnCours = {
  reservation: { debut: "2026-12-10", fin: "2026-12-17", statut: "confirmee" },
};

const droits: DroitHa[] = [
  { profil: "gestionnaire", niveau: "action", capacite: "consigne_clim", cible: "clim_salon" },
  { profil: "voyageur", niveau: "action", capacite: "consigne_clim", cible: "clim_salon" },
  { profil: "voyageur", niveau: "lecture", capacite: "lire_etat", cible: "clim_salon" },
];

function fauxJournal(overrides: Partial<CommandesHaJournal> = {}): CommandesHaJournal {
  return {
    trouverParRef: vi.fn().mockResolvedValue(null),
    enregistrer: vi.fn().mockResolvedValue(undefined),
    compterDepuis: vi.fn().mockResolvedValue(0),
    ...overrides,
  };
}

function fauxBox(etats: Record<string, unknown> = {}, apres?: Record<string, unknown>): PortHa & {
  appelsCommande: number;
} {
  const port = {
    appelsCommande: 0,
    lire: vi.fn().mockImplementation(async () => apres ?? etats),
    commander: vi.fn().mockImplementation(async () => {
      port.appelsCommande += 1;
    }),
  };
  return port as unknown as PortHa & { appelsCommande: number };
}

function service(options: {
  journal?: CommandesHaJournal;
  box?: PortHa;
  droits?: DroitHa[];
}) {
  return new CommanderHa({
    droits: {
      lister: vi.fn().mockResolvedValue(options.droits ?? droits),
    },
    capacites: chargerCapacites(CAPACITES_PAR_DEFAUT),
    journal: options.journal ?? fauxJournal(),
    box: options.box ?? fauxBox(),
    attendre: async () => {},
  });
}

const demandeGestionnaire = {
  tenantId: TENANT,
  logementId: LOGEMENT,
  boxId: BOX,
  capacite: "consigne_clim",
  cible: "clim_salon",
  valeur: 22,
  acteur: "gestionnaire@exemple.fr",
  profil: "gestionnaire" as const,
  maintenant: MAINTENANT,
};

describe("CommanderHa — autorisation avant réseau", () => {
  it("refuse une capacité absente des droits, sans appeler la box", async () => {
    const box = fauxBox();
    const resultat = await service({ box, droits: [] }).executer(demandeGestionnaire, "ref-1");

    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("non_autorise");
    expect(box.commander).not.toHaveBeenCalled();
  });

  it("refuse une valeur hors bornes, sans appeler la box", async () => {
    const box = fauxBox();
    const resultat = await service({ box }).executer(
      { ...demandeGestionnaire, valeur: 12 },
      "ref-2",
    );

    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("hors_bornes");
    expect(box.commander).not.toHaveBeenCalled();
  });

  it("refuse un voyageur hors de sa fenêtre, sans appeler la box", async () => {
    const box = fauxBox();
    const resultat = await service({ box }).executer(
      {
        ...demandeGestionnaire,
        profil: "voyageur",
        maintenant: "2026-12-09T12:00:00.000Z", // avant l'arrivée
        sejour: sejourEnCours,
      },
      "ref-3",
    );

    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("hors_fenetre");
    expect(box.commander).not.toHaveBeenCalled();
  });

  it("autorise un voyageur dans sa fenêtre", async () => {
    const box = fauxBox({ "clim_salon.temperature": 22 });
    const resultat = await service({ box }).executer(
      { ...demandeGestionnaire, profil: "voyageur", sejour: sejourEnCours },
      "ref-4",
    );

    expect(resultat.outcome).toBe("performed");
    expect(box.commander).toHaveBeenCalledTimes(1);
  });

  it("refuse quand le quota est atteint", async () => {
    const journal = fauxJournal({ compterDepuis: vi.fn().mockResolvedValue(10) });
    const box = fauxBox();
    const resultat = await service({ journal, box }).executer(demandeGestionnaire, "ref-5");

    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("quota_depasse");
    expect(box.commander).not.toHaveBeenCalled();
  });
});

describe("CommanderHa — vérification d'effet", () => {
  it("marque sans_effet quand l'état ne bouge pas", async () => {
    const box = fauxBox({}, { "clim_salon.temperature": 18 });
    const resultat = await service({ box }).executer(
      { ...demandeGestionnaire, valeur: 24 },
      "ref-6",
    );

    expect(resultat.outcome).toBe("sans_effet");
    expect(resultat.reason).toBe("etat_inchange");
  });

  it("marque performed quand l'état rejoint la consigne", async () => {
    const box = fauxBox({}, { "clim_salon.temperature": 24 });
    const resultat = await service({ box }).executer(
      { ...demandeGestionnaire, valeur: 24 },
      "ref-7",
    );

    expect(resultat.outcome).toBe("performed");
  });

  it("marque failed si la box refuse la commande", async () => {
    const box = fauxBox();
    (box.commander as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("timeout"));
    const resultat = await service({ box }).executer(demandeGestionnaire, "ref-8");

    expect(resultat.outcome).toBe("failed");
    expect(resultat.reason).toBe("box_injoignable");
  });
});

describe("CommanderHa — idempotence", () => {
  it("un ref déjà vu rend la réponse stockée sans second appel", async () => {
    const journal = fauxJournal({
      trouverParRef: vi.fn().mockResolvedValue({ outcome: "performed" }),
    });
    const box = fauxBox();
    const resultat = await service({ journal, box }).executer(demandeGestionnaire, "ref-9");

    expect(resultat.outcome).toBe("performed");
    expect(box.commander).not.toHaveBeenCalled();
  });
});
describe("CommanderHa — bornes du droit", () => {
  /**
   * Le propriétaire borne la clim à 18–24 quand la capacité va de 16 à 30.
   * Sans ce contrôle, « consignes bornées » ne serait qu'un mot : il pourrait
   * envoyer 30 comme n'importe quel gestionnaire.
   */
  const droitsBorne: DroitHa[] = [
    {
      profil: "proprietaire",
      niveau: "action",
      capacite: "consigne_clim",
      cible: "clim_salon",
      limites: { min: 18, max: 24 },
    },
  ];

  const demandeProprio = {
    ...demandeGestionnaire,
    acteur: "[EMAIL_10]",
    profil: "proprietaire" as const,
  };

  it("accepte une valeur dans la fourchette du droit", async () => {
    const box = fauxBox({}, { "clim_salon.temperature": 22 });
    const resultat = await service({ box, droits: droitsBorne }).executer(
      { ...demandeProprio, valeur: 22 },
      "ref-borne-1",
    );
    expect(resultat.outcome).toBe("performed");
  });

  it("refuse 30 : dans la capacité, hors du droit du propriétaire", async () => {
    const box = fauxBox();
    const resultat = await service({ box, droits: droitsBorne }).executer(
      { ...demandeProprio, valeur: 30 },
      "ref-borne-2",
    );
    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("hors_bornes");
    expect(box.commander).not.toHaveBeenCalled();
  });

  it("refuse 17 : sous la borne basse du droit", async () => {
    const box = fauxBox();
    const resultat = await service({ box, droits: droitsBorne }).executer(
      { ...demandeProprio, valeur: 17 },
      "ref-borne-3",
    );
    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("hors_bornes");
  });

  it("un droit plus LARGE que la capacité n'élargit rien", async () => {
    const tropLarge: DroitHa[] = [
      {
        profil: "proprietaire",
        niveau: "action",
        capacite: "consigne_clim",
        cible: "clim_salon",
        limites: { min: 5, max: 40 },
      },
    ];
    const box = fauxBox();
    const resultat = await service({ box, droits: tropLarge }).executer(
      { ...demandeProprio, valeur: 35 },
      "ref-borne-4",
    );
    // 35 est dans les bornes du DROIT mais hors de celles de la CAPACITÉ :
    // on garde le plus étroit des deux.
    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("hors_bornes");
  });
});
