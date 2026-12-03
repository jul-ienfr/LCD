import { describe, expect, it } from "vitest";
import type {
  CommandeExtraRepository,
  CreerCommandeExtraData,
  ResultatCommandeExtra,
} from "@/application/ports/extra-repository";
import { ChangerStatutCommandeExtra } from "@/application/use-cases/changer-statut-commande-extra";
import type { CommandeExtra, StatutCommandeExtra } from "@/domain/extra";
import { CommandeExtraRepositoryMemoire } from "../helpers/commande-extra-repository-memoire";

/**
 * Changement de statut d'une commande extra (couverture 100 %, FR-026/FR-030).
 */

const TENANT = "[CARD_1]-8111-111111111111";

async function commandeExistante(repo: CommandeExtraRepositoryMemoire) {
  const { commande } = await repo.creer({
    tenantId: TENANT,
    reservationId: "resa-1",
    extraId: "extra-1",
    quantite: 2,
    prixUnitaireCentimes: 1_500,
    totalCentimes: 3_000,
    ref: "EXTRA-1",
  });
  return commande;
}

describe("ChangerStatutCommandeExtra", () => {
  it("refuse une commande introuvable", async () => {
    const cas = new ChangerStatutCommandeExtra(new CommandeExtraRepositoryMemoire());
    await expect(
      cas.executer({ tenantId: TENANT, commandeId: "inconnue", statut: "confirmee" }),
    ).rejects.toThrow("Commande introuvable");
  });

  it("renvoie la commande inchangée quand le statut est déjà le bon", async () => {
    const repo = new CommandeExtraRepositoryMemoire();
    const commande = await commandeExistante(repo);
    const resultat = await new ChangerStatutCommandeExtra(repo).executer({
      tenantId: TENANT,
      commandeId: commande.id,
      statut: "demandee",
    });
    expect(resultat.statut).toBe("demandee");
  });

  it("refuse une transition interdite", async () => {
    const repo = new CommandeExtraRepositoryMemoire();
    const commande = await commandeExistante(repo);
    await expect(
      new ChangerStatutCommandeExtra(repo).executer({
        tenantId: TENANT,
        commandeId: commande.id,
        statut: "livree",
      }),
    ).rejects.toThrow("Transition demandee → livree interdite");
  });

  it("refuse une transition depuis un statut terminal", async () => {
    const repo = new CommandeExtraRepositoryMemoire();
    const commande = await commandeExistante(repo);
    const cas = new ChangerStatutCommandeExtra(repo);
    await cas.executer({
      tenantId: TENANT,
      commandeId: commande.id,
      statut: "refusee",
    });
    await expect(
      cas.executer({ tenantId: TENANT, commandeId: commande.id, statut: "confirmee" }),
    ).rejects.toThrow("Transition refusee → confirmee interdite");
  });

  it("signale une mise à jour impossible", async () => {
    const repo = new CommandeExtraRepositoryMemoire();
    const commande = await commandeExistante(repo);
    const perdant = new ChangerStatutCommandeExtra({
      ...repo,
      trouverParId: repo.trouverParId.bind(repo),
      changerStatut: async () => null,
    } as unknown as CommandeExtraRepository);
    await expect(
      perdant.executer({
        tenantId: TENANT,
        commandeId: commande.id,
        statut: "confirmee",
      }),
    ).rejects.toThrow("Mise à jour impossible");
  });

  it("confirme puis livre une commande", async () => {
    const repo = new CommandeExtraRepositoryMemoire();
    const commande = await commandeExistante(repo);
    const cas = new ChangerStatutCommandeExtra(repo);
    const confirmee = await cas.executer({
      tenantId: TENANT,
      commandeId: commande.id,
      statut: "confirmee",
    });
    expect(confirmee.statut).toBe("confirmee");
    const livree = await cas.executer({
      tenantId: TENANT,
      commandeId: commande.id,
      statut: "livree",
    });
    expect(livree.statut).toBe("livree");
  });
});