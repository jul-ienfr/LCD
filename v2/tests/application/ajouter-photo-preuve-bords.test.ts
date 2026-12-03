import { beforeEach, describe, expect, it } from "vitest";
import { AjouterPhotoPreuve } from "@/application/use-cases/ajouter-photo-preuve";
import type { MenagesRepository } from "@/application/ports/menages-repository";
import type {
  CreerPhotoPreuveData,
  PhotoPreuve,
  PhotoPreuveRepository,
} from "@/application/ports/photo-preuve-repository";
import type { StockageFichiers } from "@/application/ports/stockage";
import type { Menage } from "@/domain/menage";

const TENANT = "t-photo0001";
const LOGEMENT = "l-photo0002";
const MENAGE = "m-photo0003";

function menage(): Menage {
  return {
    id: MENAGE,
    tenantId: TENANT,
    logementId: LOGEMENT,
    reservationId: null,
    ref: "MEN-0002",
    date: "2026-11-01",
    statut: "planifie",
    notes: "",
    score: null,
    coutCentimes: null,
    dureeMinutes: null,
    taches: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

class PhotosMemoire implements PhotoPreuveRepository {
  readonly photos: PhotoPreuve[] = [];
  supprimerResultat = true;

  async listerParMenage(_tenantId: string, menageId: string) {
    return this.photos.filter((photo) => photo.menageId === menageId);
  }
  async listerParLogement() {
    return this.photos;
  }
  async trouverParId() {
    return this.photos[0] ?? null;
  }
  async totalOctetsParLogement() {
    return this.photos.reduce((somme, photo) => somme + photo.tailleOctets, 0);
  }
  async listerPlusAnciennes() {
    return [...this.photos].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
  }
  async creer(data: CreerPhotoPreuveData) {
    const photo: PhotoPreuve = {
      ...data,
      id: crypto.randomUUID(),
      createdAt: new Date(),
    };
    this.photos.push(photo);
    return photo;
  }
  async supprimer() {
    if (this.supprimerResultat) this.photos.splice(0, 1);
    return this.supprimerResultat;
  }
}

class StockageMemoire implements StockageFichiers {
  readonly fichiers = new Map<string, Uint8Array>();
  echecsSuppression = 0;

  async put(key: string, body: Uint8Array) {
    this.fichiers.set(key, body);
  }
  async get(key: string) {
    const body = this.fichiers.get(key);
    if (!body) throw new Error("absent");
    return body;
  }
  async signedUrl(key: string) {
    return `/api/photos/${key}`;
  }
  async delete(key: string) {
    if (this.echecsSuppression > 0) {
      this.echecsSuppression -= 1;
      throw new Error("suppression impossible");
    }
    this.fichiers.delete(key);
  }
}

describe("ajout d'une photo de preuve — chemins défensifs", () => {
  let photos: PhotosMemoire;
  let stockage: StockageMemoire;
  let ajouter: AjouterPhotoPreuve;

  beforeEach(() => {
    const menages = {
      trouverParId: async (tenantId: string, id: string) =>
        tenantId === TENANT && id === MENAGE ? menage() : null,
    } as unknown as MenagesRepository;
    photos = new PhotosMemoire();
    stockage = new StockageMemoire();
    ajouter = new AjouterPhotoPreuve(menages, photos, stockage);
  });

  it("refuse une phase inconnue", async () => {
    await expect(
      ajouter.executer({
        tenantId: TENANT,
        menageId: MENAGE,
        phase: "pendant",
        contentType: "image/jpeg",
        octets: new Uint8Array([1]),
      }),
    ).rejects.toMatchObject({ code: "PHOTO_INVALIDE" });
  });

  it("refuse une pièce trop longue", async () => {
    await expect(
      ajouter.executer({
        tenantId: TENANT,
        menageId: MENAGE,
        phase: "avant",
        piece: "x".repeat(61),
        contentType: "image/jpeg",
        octets: new Uint8Array([1]),
      }),
    ).rejects.toMatchObject({ code: "PHOTO_INVALIDE" });
  });

  it("ignore une photo ancienne introuvable lors de l'éviction", async () => {
    const troisGo = 3 * 1024 * 1024 * 1024;
    await photos.creer({
      tenantId: TENANT,
      menageId: MENAGE,
      logementId: LOGEMENT,
      ref: "ancienne-0",
      phase: "avant",
      piece: "",
      chemin: "ancienne-0.jpg",
      contentType: "image/jpeg",
      tailleOctets: troisGo,
    });
    // Le dépôt renvoie des identifiants qui ne correspondent à aucune photo.
    photos.listerPlusAnciennes = async () => [
      { ...photos.photos[0]!, id: "fantome", tailleOctets: 6 * 1024 * 1024 * 1024 },
    ];

    const resultat = await ajouter.executer({
      tenantId: TENANT,
      menageId: MENAGE,
      phase: "apres",
      contentType: "image/jpeg",
      octets: new Uint8Array([1]),
    });

    expect(resultat.evincees).toBe(0);
    expect(photos.photos).toHaveLength(2);
  });

  it("ne compte pas une photo que le dépôt refuse de supprimer", async () => {
    const cinqGo = 5 * 1024 * 1024 * 1024;
    await photos.creer({
      tenantId: TENANT,
      menageId: MENAGE,
      logementId: LOGEMENT,
      ref: "ancienne-0",
      phase: "avant",
      piece: "",
      chemin: "ancienne-0.jpg",
      contentType: "image/jpeg",
      tailleOctets: cinqGo,
    });
    photos.supprimerResultat = false;

    const resultat = await ajouter.executer({
      tenantId: TENANT,
      menageId: MENAGE,
      phase: "apres",
      contentType: "image/jpeg",
      octets: new Uint8Array([1]),
    });

    expect(resultat.evincees).toBe(0);
  });

  it("laisse l'erreur de suppression de fichier silencieuse pendant l'éviction", async () => {
    const cinqGo = 5 * 1024 * 1024 * 1024;
    await photos.creer({
      tenantId: TENANT,
      menageId: MENAGE,
      logementId: LOGEMENT,
      ref: "ancienne-0",
      phase: "avant",
      piece: "",
      chemin: "ancienne-0.jpg",
      contentType: "image/jpeg",
      tailleOctets: cinqGo,
    });
    stockage.fichiers.set("ancienne-0.jpg", new Uint8Array([1]));
    stockage.echecsSuppression = 1;

    const resultat = await ajouter.executer({
      tenantId: TENANT,
      menageId: MENAGE,
      phase: "apres",
      contentType: "image/jpeg",
      octets: new Uint8Array([1]),
    });

    expect(resultat.evincees).toBe(1);
  });

  it("supprime le fichier téléversé quand l'enregistrement échoue", async () => {
    photos.creer = async () => {
      throw new Error("base indisponible");
    };
    stockage.echecsSuppression = 0;
    await expect(
      ajouter.executer({
        tenantId: TENANT,
        menageId: MENAGE,
        phase: "avant",
        contentType: "image/jpeg",
        octets: new Uint8Array([1]),
      }),
    ).rejects.toThrow("base indisponible");
    expect(stockage.fichiers.size).toBe(0);
  });

  it("ignore un échec de nettoyage après une erreur d'enregistrement", async () => {
    photos.creer = async () => {
      throw new Error("base indisponible");
    };
    // La première suppression (nettoyage) échoue, l'erreur d'origine remonte.
    stockage.echecsSuppression = 1;
    await expect(
      ajouter.executer({
        tenantId: TENANT,
        menageId: MENAGE,
        phase: "avant",
        contentType: "image/jpeg",
        octets: new Uint8Array([1]),
      }),
    ).rejects.toThrow("base indisponible");
  });
});
