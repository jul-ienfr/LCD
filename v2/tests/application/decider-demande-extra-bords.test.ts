import { describe, expect, it } from "vitest";
import type { DemandesExtraRepository } from "@/application/ports/demandes-extra-repository";
import {
  DeciderDemandeExtra,
  deciderDemandeExtraApplication,
} from "@/application/use-cases/decider-demande-extra";
import { DemanderExtra } from "@/application/use-cases/demander-extra";
import { courriel, LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { DemandesExtraRepositoryMemoire } from "../helpers/demandes-extra-repository-memoire";

const ENTREE = {
  tenantId: TENANT,
  logementId: LOGEMENT,
  reservationId: "33333333-3333-4333-8333-333333333333",
  type: "depart-tardif" as const,
  prixNuitCentimes: 20_000,
};

async function preparer() {
  const demandes = new DemandesExtraRepositoryMemoire();
  const demande = await new DemanderExtra({ demandes }).executer(ENTREE);
  return { demandes, demande };
}

describe("DeciderDemandeExtra — bords", () => {
  it("utilise l'horloge injectée quand aucune date n'est passée", async () => {
    const { demandes, demande } = await preparer();
    const resultat = await new DeciderDemandeExtra({
      demandes,
      horloge: () => "2027-06-01T08:00:00.000Z",
    }).executer({
      tenantId: TENANT,
      demandeId: demande.id,
      decision: "validee",
      par: courriel("staff"),
    });

    expect(resultat.demande.statut).toBe("validee");
    expect(resultat.demande.decideeLe).toBe("2027-06-01T08:00:00.000Z");
  });

  it("signale une mise à jour impossible quand le dépôt retourne null", async () => {
    const { demandes, demande } = await preparer();
    const enPanne: DemandesExtraRepository = {
      enregistrer: demandes.enregistrer.bind(demandes),
      trouverParId: demandes.trouverParId.bind(demandes),
      trouverParRef: demandes.trouverParRef.bind(demandes),
      lister: demandes.lister.bind(demandes),
      listerParReservation: demandes.listerParReservation.bind(demandes),
      marquerStatut: async () => null,
    };

    await expect(
      new DeciderDemandeExtra({ demandes: enPanne }).executer({
        tenantId: TENANT,
        demandeId: demande.id,
        decision: "validee",
        par: courriel("staff"),
      }),
    ).rejects.toMatchObject({ code: "DEMANDE_EXTRA_INVALIDE" });
  });

  it("marque une demande déjà facturée comme non modifiée", async () => {
    const { demandes, demande } = await preparer();
    await new DeciderDemandeExtra({ demandes }).executer({
      tenantId: TENANT,
      demandeId: demande.id,
      decision: "validee",
      par: courriel("staff"),
    });
    const resultat = await new DeciderDemandeExtra({ demandes }).executer({
      tenantId: TENANT,
      demandeId: demande.id,
      decision: "facturee",
      par: courriel("staff"),
    });
    expect(resultat.demande.statut).toBe("facturee");
    expect(resultat.modifiee).toBe(true);
  });

  it("retombe sur l'auteur et l'instant d'appel quand la ligne n'en porte pas", async () => {
    const { demandes, demande } = await preparer();
    // Ligne historique : validée en base sans auteur ni horodatage.
    const ligne = demandes.rows[0]!;
    ligne.statut = "validee";
    ligne.decideePar = null as unknown as string;
    ligne.decideeLe = null as unknown as string;

    let enregistre: { par: string; maintenant?: string } | null = null;
    const repo: DemandesExtraRepository = {
      enregistrer: demandes.enregistrer.bind(demandes),
      trouverParId: demandes.trouverParId.bind(demandes),
      trouverParRef: demandes.trouverParRef.bind(demandes),
      lister: demandes.lister.bind(demandes),
      listerParReservation: demandes.listerParReservation.bind(demandes),
      marquerStatut: async (tenantId, id, statut, options) => {
        enregistre = { par: options.par, maintenant: options.maintenant };
        return demandes.marquerStatut(tenantId, id, statut, options);
      },
    };

    const resultat = await new DeciderDemandeExtra({ demandes: repo }).executer({
      tenantId: TENANT,
      demandeId: demande.id,
      decision: "facturee",
      par: courriel("staff"),
      maintenant: "2027-07-01T09:00:00.000Z",
    });

    expect(resultat.demande.statut).toBe("facturee");
    expect(enregistre).toEqual({
      par: courriel("staff"),
      maintenant: "2027-07-01T09:00:00.000Z",
    });
  });

  it("expose le raccourci fonctionnel", async () => {
    const { demandes, demande } = await preparer();
    const resultat = await deciderDemandeExtraApplication(
      {
        tenantId: TENANT,
        demandeId: demande.id,
        decision: "validee",
        par: courriel("staff"),
      },
      { demandes },
    );
    expect(resultat.demande.statut).toBe("validee");
    expect(resultat.modifiee).toBe(true);
  });
});
