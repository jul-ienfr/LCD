import { describe, expect, it } from "vitest";
import { DefinirEnregistrementLogement } from "@/application/use-cases/definir-enregistrement-logement";
import type { EnregistrementLogementRepository } from "@/application/ports/logement-repository";
import type { Logement } from "@/domain/logement";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";

describe("définir l'enregistrement d'un logement (FR-015)", () => {
  it("refuse un logement introuvable", async () => {
    const cas = new DefinirEnregistrementLogement(new LogementRepositoryMemoire());
    await expect(
      cas.executer({
        tenantId: "t1",
        logementId: "absent",
        numeroEnregistrement: "06088202600012",
        enregistrementObligatoire: true,
      }),
    ).rejects.toMatchObject({ code: "LOGEMENT_INTROUVABLE" });
  });

  it("refuse un numéro invalide sans rien écrire", async () => {
    const logements = new LogementRepositoryMemoire();
    const logement = await logements.creer({ tenantId: "t1", code: "log1", nom: "Logement 1" });
    const cas = new DefinirEnregistrementLogement(logements);
    await expect(
      cas.executer({
        tenantId: "t1",
        logementId: logement.id,
        numeroEnregistrement: "x!",
        enregistrementObligatoire: true,
      }),
    ).rejects.toMatchObject({ code: "ENREGISTREMENT_INVALIDE" });
    expect((await logements.trouverParId("t1", logement.id))?.numeroEnregistrement).toBeUndefined();
  });

  it("refuse de rendre incompatible un logement publié", async () => {
    const logements = new LogementRepositoryMemoire();
    const logement = await logements.creer({ tenantId: "t1", code: "log2", nom: "Logement 2" });
    await logements.definirCopro("t1", logement.id, true);
    await logements.changerPublication("t1", logement.id, "publiee");
    const cas = new DefinirEnregistrementLogement(logements);
    await expect(
      cas.executer({
        tenantId: "t1",
        logementId: logement.id,
        numeroEnregistrement: "",
        enregistrementObligatoire: true,
      }),
    ).rejects.toMatchObject({ code: "ENREGISTREMENT_PUBLICATION" });
  });

  it("enregistre un numéro valide et l'obligation de la commune", async () => {
    const logements = new LogementRepositoryMemoire();
    const logement = await logements.creer({ tenantId: "t1", code: "log3", nom: "Logement 3" });
    const cas = new DefinirEnregistrementLogement(logements);
    const resultat = await cas.executer({
      tenantId: "t1",
      logementId: logement.id,
      numeroEnregistrement: " 06088202600012 ",
      enregistrementObligatoire: true,
    });
    expect(resultat.numeroEnregistrement).toBe("06088202600012");
    expect(resultat.enregistrementObligatoire).toBe(true);
  });

  it("signale une disparition pendant l'écriture", async () => {
    const logement = {
      id: "l1",
      publication: "brouillon",
    } as unknown as Logement;
    const depot: EnregistrementLogementRepository = {
      async trouverParId() {
        return logement;
      },
      async definirEnregistrement() {
        return null;
      },
    };
    const cas = new DefinirEnregistrementLogement(depot);
    await expect(
      cas.executer({
        tenantId: "t1",
        logementId: "l1",
        numeroEnregistrement: "06088202600012",
        enregistrementObligatoire: false,
      }),
    ).rejects.toMatchObject({ code: "LOGEMENT_INTROUVABLE" });
  });
});
