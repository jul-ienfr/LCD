import { describe, expect, it } from "vitest";
import type {
  EnregistrerProfilPrestataireData,
  PrestataireRepository,
} from "@/application/ports/prestataire-repository";
import { EnregistrerProfilPrestataire } from "@/application/use-cases/enregistrer-profil-prestataire";
import { ErreurMetier } from "@/domain/erreurs";
import type { ProfilPrestataire } from "@/domain/prestataire";

class MemoirePrestataires implements PrestataireRepository {
  profils: ProfilPrestataire[] = [
    {
      userId: "u1",
      tenantId: "t1",
      nom: "Ada",
      email: "ada@example.test",
      telephone: null,
      specialites: [],
      tarifHoraireCentimes: null,
      zones: [],
      rcExpireLe: "2027-01-01",
      actif: true,
    },
  ];
  enregistrements: EnregistrerProfilPrestataireData[] = [];

  async lister(tenantId: string) {
    return this.profils.filter((profil) => profil.tenantId === tenantId);
  }

  async trouver(tenantId: string, userId: string) {
    return (
      this.profils.find(
        (profil) => profil.tenantId === tenantId && profil.userId === userId,
      ) ?? null
    );
  }

  async enregistrer(data: EnregistrerProfilPrestataireData) {
    this.enregistrements.push(data);
    const existant = await this.trouver(data.tenantId, data.userId);
    if (!existant) throw new ErreurMetier("PRESTATAIRE_INVALIDE", "inconnu");
    return {
      ...existant,
      telephone: data.telephone,
      specialites: data.specialites as ProfilPrestataire["specialites"],
      tarifHoraireCentimes: data.tarifHoraireCentimes,
      zones: data.zoneIds.map((id) => ({ id, nom: id })),
    };
  }
}

describe("enregistrement du profil prestataire (FR-049)", () => {
  it("valide puis transmet un profil complet", async () => {
    const depot = new MemoirePrestataires();
    const profil = await new EnregistrerProfilPrestataire(depot).executer({
      tenantId: "t1",
      userId: "u1",
      telephone: "06 12 34 56 78",
      specialites: ["menage", "menage", "accueil"],
      tarifHoraireCentimes: 2_500,
      zoneIds: ["zone-b", "zone-a"],
    });

    expect(depot.enregistrements).toHaveLength(1);
    expect(depot.enregistrements[0]).toMatchObject({
      telephone: "06 12 34 56 78",
      specialites: ["menage", "accueil"],
      tarifHoraireCentimes: 2_500,
      zoneIds: ["zone-a", "zone-b"],
    });
    expect(profil.zones.map((zone) => zone.id)).toEqual(["zone-a", "zone-b"]);
  });

  it("refuse un identifiant vide ou un prestataire hors tenant", async () => {
    const depot = new MemoirePrestataires();
    const cas = new EnregistrerProfilPrestataire(depot);
    await expect(
      cas.executer({ tenantId: "t1", userId: "  " }),
    ).rejects.toMatchObject({ code: "PRESTATAIRE_INVALIDE" });
    await expect(
      cas.executer({ tenantId: "t1", userId: "u-autre-tenant" }),
    ).rejects.toMatchObject({ code: "PRESTATAIRE_INVALIDE" });
    expect(depot.enregistrements).toHaveLength(0);
  });

  it("refuse une spécialité inconnue avant toute écriture", async () => {
    const depot = new MemoirePrestataires();
    await expect(
      new EnregistrerProfilPrestataire(depot).executer({
        tenantId: "t1",
        userId: "u1",
        specialites: ["plomberie"],
      }),
    ).rejects.toMatchObject({ code: "PRESTATAIRE_INVALIDE" });
    expect(depot.enregistrements).toHaveLength(0);
  });
});
