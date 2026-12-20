/**
 * Blocage de publication par numéro d'enregistrement (spec 011, FR-015, T041).
 * Teste l'action de route `/hote/annonce?/publication` de bout en bout avec
 * des dépôts mémoire : refus motivé, aucune écriture, puis succès avec numéro
 * valide ou commune sans obligation.
 */
import { isRedirect } from "@sveltejs/kit";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  logement: {
    id: "log-1",
    code: "log1",
    nom: "Logement 1",
    statut: "actif",
    coproVerifiee: true,
    publication: "brouillon",
    enregistrementObligatoire: true,
    numeroEnregistrement: null as string | null,
  },
  publications: [] as string[],
  traces: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({ user: { id: "u1", email: "hote@test" } }),
  tenantIdDeSession: () => "tenant-1",
  verifierAccesApi: () => null,
}));
vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));
vi.mock("@/lib/server/perimetre", () => ({
  perimetreDeSession: async () => ({
    portee: "tenant",
    toutLeTenant: true,
    attributions: [],
    niveaux: new Map(),
  }),
}));
vi.mock("@/infrastructure/db/client", () => ({
  withTenant: async (_t: string, fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      insert: () => ({
        values: async (valeur: Record<string, unknown>) => {
          etat.traces.push(valeur);
        },
      }),
    }),
}));
vi.mock("@/infrastructure/db/schema", () => ({ auditLogs: {} }));
vi.mock("@/infrastructure/db/repositories/logement-repository", () => ({
  DrizzleLogementRepository: class {
    async trouverParId() {
      return etat.logement;
    }
    async changerPublication(_t: string, _id: string, publication: string) {
      etat.publications.push(publication);
      etat.logement.publication = publication;
      return etat.logement;
    }
  },
}));
vi.mock("@/infrastructure/db/repositories/annonces-conformite-repository", () => ({
  DrizzleAnnoncesConformiteRepository: class {},
}));
vi.mock("@/infrastructure/db/repositories/reservation-repository", () => ({
  DrizzleReservationRepository: class {},
}));

import { actions } from "@/routes/hote/annonce/+page.server";

const publier = actions.publication as NonNullable<typeof actions.publication>;

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return {
    request: { formData: async () => donnees },
    url: new URL("https://lcd.test/hote/annonce"),
    locals: {},
    params: {},
  };
}

async function lancer(champs: Record<string, string>) {
  try {
    const resultat = await publier(requete(champs) as never);
    return { resultat };
  } catch (erreur) {
    if (isRedirect(erreur)) return { location: erreur.location };
    throw erreur;
  }
}

beforeEach(() => {
  etat.logement.publication = "brouillon";
  etat.logement.enregistrementObligatoire = true;
  etat.logement.numeroEnregistrement = null;
  etat.publications.length = 0;
  etat.traces.length = 0;
});

describe("publication d'un logement en commune à enregistrement obligatoire", () => {
  it("refuse sans numéro et n'écrit rien", async () => {
    const sortie = await lancer({ logementId: "log-1", publication: "publiee" });
    expect(sortie.location).toContain("erreur=publication");
    expect(etat.publications).toHaveLength(0);
  });

  it("refuse un numéro invalide et n'écrit rien", async () => {
    etat.logement.numeroEnregistrement = "x!";
    const sortie = await lancer({ logementId: "log-1", publication: "publiee" });
    expect(sortie.location).toContain("erreur=publication");
    expect(etat.publications).toHaveLength(0);
  });

  it("publie avec un numéro valide et trace l'acte", async () => {
    etat.logement.numeroEnregistrement = "06088202600012";
    const sortie = await lancer({ logementId: "log-1", publication: "publiee" });
    expect(sortie.location).toContain("publication=ok");
    expect(etat.publications).toEqual(["publiee"]);
    expect(etat.traces[0]).toMatchObject({
      action: "logement.publication",
      cible: "log-1",
    });
  });

  it("publie sans numéro hors commune à enregistrement obligatoire", async () => {
    etat.logement.enregistrementObligatoire = false;
    const sortie = await lancer({ logementId: "log-1", publication: "publiee" });
    expect(sortie.location).toContain("publication=ok");
    expect(etat.publications).toEqual(["publiee"]);
  });
});
