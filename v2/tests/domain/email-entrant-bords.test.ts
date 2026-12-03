import { describe, expect, it } from "vitest";
import {
  adresseEmailValide,
  normaliserEmailEntrant,
  slugTenantDepuisDestinataire,
} from "@/domain/email-entrant";

/**
 * E-mail entrant — refus et nettoyage (couverture 100 %, FR-030).
 */

const base = {
  messageId: "<m1@exemple.fr>",
  de: "Camille <camille@exemple.fr>",
  vers: "reponses+demo@inbox.exemple.fr",
  sujet: "Question arrivée",
  texte: "Bonjour",
};

describe("adresseEmailValide", () => {
  it("refuse une adresse trop longue ou mal formée", () => {
    expect(adresseEmailValide("a".repeat(321) + "@exemple.fr")).toBe(false);
    expect(adresseEmailValide("pas-un-email")).toBe(false);
  });
});

describe("slugTenantDepuisDestinataire — refus", () => {
  it("refuse un domaine vide ou un destinataire sans arobase", () => {
    expect(slugTenantDepuisDestinataire("reponses+demo@inbox.fr", "  ")).toBeNull();
    expect(slugTenantDepuisDestinataire("@inbox.fr", "inbox.fr")).toBeNull();
  });

  it("refuse un slug invalide", () => {
    expect(
      slugTenantDepuisDestinataire(
        "adresse avec espaces@inbox.fr",
        "inbox.fr",
      ),
    ).toBeNull();
  });
});

describe("normaliserEmailEntrant — expéditeur illisible", () => {
  it("refuse un expéditeur non textuel ou vide", () => {
    expect(normaliserEmailEntrant({ ...base, de: undefined })).toBeNull();
    expect(normaliserEmailEntrant({ ...base, de: "   " })).toBeNull();
  });
});

describe("normaliserEmailEntrant — cas ignorés", () => {
  it("retombe sur la date courante si la date est illisible", () => {
    const email = normaliserEmailEntrant({ ...base, date: "pas-une-date" });
    expect(email?.date).toBeInstanceOf(Date);
    expect(Number.isNaN(email!.date.getTime())).toBe(false);
  });

  it("ignore les pièces jointes sans nom, type ou contenu valide", () => {
    const email = normaliserEmailEntrant({
      ...base,
      piecesJointes: [
        null,
        "chaîne",
        { nomFichier: "  ", typeMime: "application/pdf", octets: new Uint8Array([1]) },
        { nomFichier: "a.pdf", typeMime: "  ", octets: new Uint8Array([1]) },
        { nomFichier: "b.pdf", typeMime: "application/pdf", octets: "texte" },
      ],
    });
    expect(email?.piecesJointes).toEqual([]);
  });

  it("nettoie un nom de fichier avec séparateurs et points", () => {
    const email = normaliserEmailEntrant({
      ...base,
      piecesJointes: [
        {
          nomFichier: "../dossier\\..\\photo.jpg",
          typeMime: "image/jpeg",
          octets: new Uint8Array([1]),
        },
      ],
    });
    expect(email?.piecesJointes[0]?.nomFichier).toBe("--dossier---photo.jpg");
  });

  it("accepte un message dont seul le sujet est renseigné", () => {
    const email = normaliserEmailEntrant({ ...base, texte: "   " });
    expect(email).not.toBeNull();
    expect(email?.texte).toBe("");
  });
});
