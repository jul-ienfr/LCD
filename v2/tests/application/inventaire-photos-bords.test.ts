import { describe, expect, it } from "vitest";
import {
  AjouterPhotoReference,
  SupprimerPhotoReference,
} from "@/application/use-cases/inventaire-photos";
import type { StockageFichiers } from "@/application/ports/stockage";
import { PhotoReferenceRepositoryMemoire } from "../helpers/photo-reference-repository-memoire";

const TENANT = "[CARD_1]-8111-111111111111";
const LOGEMENT = "22222222-[PHONE_1]-222222222222";
const OCTETS = new Uint8Array([0xff, 0xd8, 0xff]);

class StockageMemoire implements StockageFichiers {
  readonly fichiers = new Map<string, Uint8Array>();
  deleteEchoue = false;

  async put(key: string, body: Uint8Array) {
    this.fichiers.set(key, body);
  }
  async get(key: string) {
    const body = this.fichiers.get(key);
    if (!body) throw new Error("absent");
    return body;
  }
  async signedUrl(key: string, _expiresInSeconds: number) {
    return `/api/photos-reference/${key}`;
  }
  async delete(key: string) {
    if (this.deleteEchoue) throw new Error("stockage indisponible");
    this.fichiers.delete(key);
  }
}

/** Dépôt dont la création échoue : le fichier déjà stocké doit être effacé. */
class PhotosCreationKO extends PhotoReferenceRepositoryMemoire {
  override async creer(): Promise<never> {
    throw new Error("insertion refusée");
  }
}

/** Suppression en base impossible (course avec une purge concurrente). */
class PhotosSansSuppression extends PhotoReferenceRepositoryMemoire {
  override async supprimer(): Promise<boolean> {
    return false;
  }
}

describe("inventaire-photos — bords", () => {
  it("efface le fichier stocké quand la création en base échoue", async () => {
    const stockage = new StockageMemoire();
    const photos = new PhotosCreationKO();

    await expect(
      new AjouterPhotoReference(photos, stockage).executer({
        tenantId: TENANT,
        logementId: LOGEMENT,
        piece: "Cuisine",
        contentType: "image/jpeg",
        octets: OCTETS,
      }),
    ).rejects.toThrow(/insertion refusée/);

    // Le stockage a été nettoyé après l'échec d'écriture.
    expect(stockage.fichiers.size).toBe(0);
  });

  it("ignore un échec de nettoyage du stockage après une création ratée", async () => {
    const stockage = new StockageMemoire();
    stockage.deleteEchoue = true;
    const photos = new PhotosCreationKO();

    // L'erreur d'insertion reste l'erreur remontée, pas celle du nettoyage.
    await expect(
      new AjouterPhotoReference(photos, stockage).executer({
        tenantId: TENANT,
        logementId: LOGEMENT,
        piece: "Cuisine",
        contentType: "image/jpeg",
        octets: OCTETS,
      }),
    ).rejects.toThrow(/insertion refusée/);
  });

  it("supprime le fichier même si le dépôt ne confirme pas la suppression", async () => {
    const stockage = new StockageMemoire();
    const photos = new PhotosSansSuppression();
    const photo = photos.definir(TENANT, LOGEMENT, "Cuisine", "ref-1");
    await stockage.put(photo.chemin, OCTETS);

    const resultat = await new SupprimerPhotoReference(photos, stockage).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      id: photo.id,
    });

    expect(resultat.id).toBe(photo.id);
    expect(stockage.fichiers.has(photo.chemin)).toBe(false);
  });

  it("ignore un échec de suppression du fichier de référence", async () => {
    const stockage = new StockageMemoire();
    stockage.deleteEchoue = true;
    const photos = new PhotoReferenceRepositoryMemoire();
    const photo = photos.definir(TENANT, LOGEMENT, "Cuisine", "ref-2");

    const resultat = await new SupprimerPhotoReference(photos, stockage).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      id: photo.id,
    });

    expect(resultat.id).toBe(photo.id);
    expect(await photos.trouverParId(TENANT, photo.id)).toBeNull();
  });
});
