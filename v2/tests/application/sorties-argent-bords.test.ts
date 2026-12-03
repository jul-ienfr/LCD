import { describe, expect, it } from "vitest";
import type {
  CreerValidationSensibleData,
  ValidationSensibleRepository,
} from "@/application/ports/validation-sensible-repository";
import { SortiesArgent } from "@/application/use-cases/sorties-argent";
import type {
  TypeValidationSensible,
  ValidationSensible,
} from "@/domain/validation-sensible";
import { courriel, INCONNU, TENANT } from "../helpers/identifiants-bords";

class ValidationsMemoire implements ValidationSensibleRepository {
  valeurs: ValidationSensible[] = [];

  async creer(data: CreerValidationSensibleData): Promise<ValidationSensible> {
    const validation: ValidationSensible = {
      id: crypto.randomUUID(),
      tenantId: data.tenantId,
      type: data.type,
      cibleId: data.cibleId,
      ref: data.ref,
      montantCentimes: data.montantCentimes,
      payload: data.payload,
      demandeurId: data.demandeurId,
      demandeurEmail: data.demandeurEmail,
      statut: "en_attente",
      decideurId: null,
      decideurEmail: null,
      motifDecision: null,
      decideLe: null,
      payeeLe: null,
      createdAt: new Date(),
    };
    this.valeurs.push(validation);
    return validation;
  }

  async trouverParId(_tenantId: string, id: string) {
    return this.valeurs.find((validation) => validation.id === id) ?? null;
  }

  async trouverEnAttente(
    _tenantId: string,
    type: TypeValidationSensible,
    cibleId: string,
  ) {
    return (
      this.valeurs.find(
        (validation) =>
          validation.type === type && validation.cibleId === cibleId,
      ) ?? null
    );
  }

  async listerEnAttente() {
    return this.valeurs.filter((validation) => validation.statut === "en_attente");
  }

  async listerParTypes(_tenantId: string, types: readonly TypeValidationSensible[]) {
    return this.valeurs.filter((validation) => types.includes(validation.type));
  }

  async marquerPayee(
    _tenantId: string,
    id: string,
    acteurId: string,
    acteurEmail: string,
  ) {
    const validation = this.valeurs.find((entree) => entree.id === id);
    if (!validation || validation.statut !== "approuvee") return null;
    validation.statut = "payee";
    validation.decideurId = acteurId;
    validation.decideurEmail = acteurEmail;
    validation.payeeLe = new Date();
    return validation;
  }

  async decider(
    _tenantId: string,
    id: string,
    statut: "approuvee" | "rejetee",
    decideurId: string,
    decideurEmail: string,
    motifDecision: string | null,
  ) {
    const validation = this.valeurs.find((entree) => entree.id === id);
    if (!validation || validation.statut !== "en_attente") return null;
    validation.statut = statut;
    validation.decideurId = decideurId;
    validation.decideurEmail = decideurEmail;
    validation.motifDecision = motifDecision;
    validation.decideLe = new Date();
    return validation;
  }
}

function demande(reference: string) {
  return {
    tenantId: TENANT,
    type: "remboursement" as const,
    beneficiaire: "Camille Martin",
    montantCentimes: 12_050,
    motif: "Séjour écourté.",
    reference,
    demandeurId: "user-1",
    demandeurEmail: courriel("demandeur"),
  };
}

describe("SortiesArgent — bords", () => {
  it("dérive une référence de repli quand aucune n'est fournie", async () => {
    const repo = new ValidationsMemoire();
    const validation = await new SortiesArgent(repo).demander(demande(""));
    expect(validation.ref).toMatch(/^sortie-[0-9a-f]{8}$/);
  });

  it("refuse de décider une demande introuvable", async () => {
    await expect(
      new SortiesArgent(new ValidationsMemoire()).decider({
        tenantId: TENANT,
        validationId: INCONNU,
        decision: "approuvee",
        decideurId: "user-2",
        decideurEmail: courriel("decideur"),
        motifDecision: null,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_SENSIBLE_INVALIDE" });
  });

  it("refuse de décider une demande d'un autre type que sortie d'argent", async () => {
    const repo = new ValidationsMemoire();
    const sorties = new SortiesArgent(repo);
    const validation = await sorties.demander(demande("RES-1"));
    repo.valeurs[0]!.type = "caution_retenue";

    await expect(
      sorties.decider({
        tenantId: TENANT,
        validationId: validation.id,
        decision: "approuvee",
        decideurId: "user-2",
        decideurEmail: courriel("decideur"),
        motifDecision: null,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_SENSIBLE_INVALIDE" });
  });

  it("refuse de décider une demande déjà traitée", async () => {
    const repo = new ValidationsMemoire();
    const sorties = new SortiesArgent(repo);
    const validation = await sorties.demander(demande("RES-2"));
    repo.valeurs[0]!.statut = "payee";

    await expect(
      sorties.decider({
        tenantId: TENANT,
        validationId: validation.id,
        decision: "rejetee",
        decideurId: "user-2",
        decideurEmail: courriel("decideur"),
        motifDecision: "Trop tard.",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_SENSIBLE_INVALIDE" });
  });

  it("signale une décision impossible quand le dépôt retourne null", async () => {
    const repo = new ValidationsMemoire();
    const sorties = new SortiesArgent(repo);
    const validation = await sorties.demander(demande("RES-3"));
    const enPanne: ValidationSensibleRepository = {
      creer: repo.creer.bind(repo),
      trouverParId: repo.trouverParId.bind(repo),
      trouverEnAttente: repo.trouverEnAttente.bind(repo),
      listerEnAttente: repo.listerEnAttente.bind(repo),
      listerParTypes: repo.listerParTypes.bind(repo),
      marquerPayee: repo.marquerPayee.bind(repo),
      decider: async () => null,
    };

    await expect(
      new SortiesArgent(enPanne).decider({
        tenantId: TENANT,
        validationId: validation.id,
        decision: "approuvee",
        decideurId: "user-2",
        decideurEmail: courriel("decideur"),
        motifDecision: null,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_SENSIBLE_INVALIDE" });
  });

  it("signale un paiement impossible quand le dépôt retourne null", async () => {
    const repo = new ValidationsMemoire();
    const sorties = new SortiesArgent(repo);
    const validation = await sorties.demander(demande("RES-5"));
    await sorties.decider({
      tenantId: TENANT,
      validationId: validation.id,
      decision: "approuvee",
      decideurId: "user-2",
      decideurEmail: courriel("decideur"),
      motifDecision: null,
    });
    const enPanne: ValidationSensibleRepository = {
      creer: repo.creer.bind(repo),
      trouverParId: repo.trouverParId.bind(repo),
      trouverEnAttente: repo.trouverEnAttente.bind(repo),
      listerEnAttente: repo.listerEnAttente.bind(repo),
      listerParTypes: repo.listerParTypes.bind(repo),
      marquerPayee: async () => null,
      decider: repo.decider.bind(repo),
    };

    await expect(
      new SortiesArgent(enPanne).payer({
        tenantId: TENANT,
        validationId: validation.id,
        acteurId: "user-2",
        acteurEmail: courriel("decideur"),
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_SENSIBLE_INVALIDE" });
  });

  it("signale un paiement impossible quand la sortie est déjà payée", async () => {
    const repo = new ValidationsMemoire();
    const sorties = new SortiesArgent(repo);
    const validation = await sorties.demander(demande("RES-4"));
    await sorties.decider({
      tenantId: TENANT,
      validationId: validation.id,
      decision: "approuvee",
      decideurId: "user-2",
      decideurEmail: courriel("decideur"),
      motifDecision: null,
    });
    repo.valeurs[0]!.statut = "payee";

    await expect(
      sorties.payer({
        tenantId: TENANT,
        validationId: validation.id,
        acteurId: "user-2",
        acteurEmail: courriel("decideur"),
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_SENSIBLE_INVALIDE" });
  });
});
