import { describe, expect, it } from "vitest";
import type { Paiement } from "@/domain/paiement";
import {
  alerteEcart,
  montantCentimes,
  orphelinesAnciennes,
  parseCsvBanque,
  periodeReleve,
  rapprocher,
} from "@/domain/rapprochement";

function paiement(overrides: Partial<Paiement> = {}): Paiement {
  return {
    id: crypto.randomUUID(),
    tenantId: "t1",
    factureId: "f1",
    reservationId: null,
    echeanceId: null,
    externalId: null,
    ref: "PAY-0001",
    montantCentimes: 45000,
    mode: "virement",
    datePaiement: "2026-10-14",
    reference: "VIR-2026-001",
    notes: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("CSV bancaire", () => {
  it("lit un montant signé avec virgule et espaces", () => {
    expect(montantCentimes("1 234,56")).toBe(123456);
    expect(montantCentimes("-32,50")).toBe(-3250);
    expect(montantCentimes("(12,00)")).toBe(-1200);
    expect(montantCentimes("12.5")).toBe(1250);
    expect(montantCentimes("abc")).toBeNull();
  });

  it("parse l'en-tête français, les dates et les guillemets", () => {
    const resultat = parseCsvBanque(
      [
        "Date;Libellé;Montant;Référence",
        '15/10/2026;"VIR Client; DUPONT";450,00;VIR-2026-001',
        "16/10/2026;PRLV Charges;-32,50;",
      ].join("\n"),
    );
    expect(resultat.erreurs).toEqual([]);
    expect(resultat.lignes).toEqual([
      {
        dateOperation: "2026-10-15",
        libelle: "VIR Client; DUPONT",
        montantCentimes: 45000,
        reference: "VIR-2026-001",
      },
      {
        dateOperation: "2026-10-16",
        libelle: "PRLV Charges",
        montantCentimes: -3250,
        reference: null,
      },
    ]);
    expect(periodeReleve(resultat.lignes)).toEqual({
      debut: "2026-10-15",
      fin: "2026-10-16",
    });
  });

  it("accepte les colonnes débit et crédit séparées", () => {
    const resultat = parseCsvBanque(
      [
        "date,libelle,debit,credit",
        "2026-10-15,Encaissement,,780.00",
        "2026-10-16,Frais,12.50,",
      ].join("\n"),
    );
    expect(resultat.erreurs).toEqual([]);
    expect(resultat.lignes.map((ligne) => ligne.montantCentimes)).toEqual([
      78000, -1250,
    ]);
  });

  it("rejette les lignes invalides sans import partiel", () => {
    const resultat = parseCsvBanque(
      [
        "date;libelle;montant",
        "15/10/2026;OK;10,00",
        "31/02/2026;Date impossible;10,00",
        "16/10/2026;;10,00",
        "17/10/2026;Montant;abc",
      ].join("\n"),
    );
    expect(resultat.lignes).toHaveLength(1);
    expect(resultat.erreurs.map((erreur) => erreur.ligne)).toEqual([3, 4, 5]);
  });

  it("refuse un en-tête incomplet", () => {
    const resultat = parseCsvBanque("date;libelle\n15/10/2026;X");
    expect(resultat.lignes).toEqual([]);
    expect(resultat.erreurs[0]?.message).toContain("En-tête attendu");
  });

  it("gère un guillemet échappé et un montant préfixé par +", () => {
    const resultat = parseCsvBanque(
      [
        "date;libelle;montant",
        '2026-10-15;"VIR ""DUPONT""";+100,00',
        "",
      ].join("\n"),
    );
    expect(resultat.lignes[0]?.libelle).toBe('VIR "DUPONT"');
    expect(resultat.lignes[0]?.montantCentimes).toBe(10000);
  });

  it("refuse un fichier sans données après l'en-tête", () => {
    const resultat = parseCsvBanque("date;libelle;montant");
    expect(resultat.erreurs[0]?.message).toContain("vide");
  });

  it("refuse une date au format inconnu", () => {
    const resultat = parseCsvBanque(
      ["date;libelle;montant", "15 oct 2026;Test;10,00", ""].join("\n"),
    );
    expect(resultat.erreurs[0]?.message).toContain("Date invalide");
  });

  it("refuse plus de 2000 lignes de données", () => {
    const lignes = ["date;libelle;montant"];
    for (let i = 0; i < 2001; i += 1) lignes.push(`2026-10-15;L${i};10,00`);
    const resultat = parseCsvBanque(lignes.join("\n"));
    expect(resultat.erreurs[0]?.message).toContain("Maximum");
  });

  it("rapproche des lignes plus courtes que l'en-tête (cellules absentes)", () => {
    const resultat = parseCsvBanque(
      [
        "date;libelle;montant;reference",
        "2026-10-15;Court;10,00",
        "",
      ].join("\n"),
    );
    expect(resultat.lignes[0]?.reference).toBeNull();
  });

  it("place en tête la candidate dont la référence est absente", () => {
    const sansReference = paiement({
      id: "sans",
      reference: null,
      montantCentimes: 1000,
      datePaiement: "2026-10-18",
    });
    const avecReference = paiement({
      id: "avec",
      reference: "REF-B",
      montantCentimes: 1000,
      datePaiement: "2026-10-14",
    });
    // Ordre d'entrée : la candidate SANS référence d'abord. Le libellé cite
    // REF-B, donc la candidate AVEC référence doit passer devant.
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-15",
          libelle: "VIR REF-B",
          montantCentimes: 1000,
          reference: null,
        },
      ],
      [sansReference, avecReference],
    );
    expect(resultat.lignes[0]?.paiementId).toBe("avec");
  });

  it("garde l'ordre d'entrée quand aucune référence n'est comparable", () => {
    const premier = paiement({
      id: "premier",
      reference: null,
      montantCentimes: 1000,
      datePaiement: "2026-10-15",
    });
    const second = paiement({
      id: "second",
      reference: null,
      montantCentimes: 1000,
      datePaiement: "2026-10-15",
    });
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-15",
          libelle: "VIR",
          montantCentimes: 1000,
          reference: null,
        },
      ],
      [premier, second],
    );
    expect(resultat.lignes[0]?.paiementId).toBe("premier");
  });

  it("signale un montant nul dans les deux colonnes", () => {
    const resultat = parseCsvBanque(
      [
        "date;libelle;debit;credit",
        "2026-10-15;Nul;0,00;0,00",
        "",
      ].join("\n"),
    );
    expect(
      resultat.erreurs.some((erreur) => erreur.message.includes("Montant invalide")),
    ).toBe(true);
  });

  it("accepte des lignes plus courtes que l'en-tête (cellules manquantes)", () => {
    const resultat = parseCsvBanque(
      [
        "date;libelle;montant;reference",
        "2026-10-15;Sans reference;10,00",
        "2026-10-16;Court",
        "",
      ].join("\n"),
    );
    // La 1re ligne n'a pas de référence (colonne absente), la 2e n'a pas de montant.
    expect(resultat.lignes[0]?.reference).toBeNull();
    expect(resultat.lignes[0]?.montantCentimes).toBe(1000);
    expect(resultat.erreurs).toHaveLength(1);
    expect(resultat.erreurs[0]?.message).toContain("Montant invalide");
  });

  it("accepte un en-tête de débit/crédit et une ligne sans colonne crédit", () => {
    const resultat = parseCsvBanque(
      [
        "date;libelle;debit;credit",
        "2026-10-15;Debit seul;12,50",
        "2026-10-16;Referent;",
        "",
      ].join("\n"),
    );
    // Ligne à 2 cellules : `credit` absent retombe sur "".
    expect(resultat.lignes[0]?.montantCentimes).toBe(-1250);
    expect(resultat.erreurs[0]?.message).toContain("Montant invalide");
  });

  it("signale une ligne de débit trop courte (cellule débit absente)", () => {
    const resultat = parseCsvBanque(
      ["date;libelle;debit;credit", "2026-10-15;Court", ""].join("\n"),
    );
    // `debit` absent retombe sur "" : la ligne est refusée, jamais importée à zéro.
    expect(resultat.lignes).toHaveLength(0);
    expect(resultat.erreurs[0]?.message).toContain("Montant invalide");
  });
});

describe("rapprochement", () => {
  it("rapproche par montant, date et référence puis signale les orphelines", () => {
    const attendu = paiement();
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-15",
          libelle: "VIR VIR-2026-001 DUPONT",
          montantCentimes: 45000,
          reference: null,
        },
        {
          dateOperation: "2026-10-16",
          libelle: "ESPECES DIVERS",
          montantCentimes: 10000,
          reference: null,
        },
        {
          dateOperation: "2026-10-17",
          libelle: "FRAIS BANCAIRES",
          montantCentimes: -3250,
          reference: null,
        },
      ],
      [attendu],
    );

    expect(resultat.lignes.map((ligne) => ligne.statut)).toEqual([
      "rapproche",
      "orpheline",
      "ignoree",
    ]);
    expect(resultat.lignes[0]?.paiementId).toBe(attendu.id);
    expect(resultat.totalCreditsCentimes).toBe(55000);
    expect(resultat.totalDebitsCentimes).toBe(-3250);
    expect(resultat.attendusCentimes).toBe(45000);
    expect(resultat.ecartBp).toBe(1818);
    expect(alerteEcart(resultat.ecartBp)).toBe(true);
    expect(resultat.paiementsNonRetrouves).toEqual([]);
  });

  it("ne rapproche pas au-delà de 3 jours et liste le paiement manquant", () => {
    const attendu = paiement({ datePaiement: "2026-10-01" });
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-10",
          libelle: "VIR TARDIF",
          montantCentimes: 45000,
          reference: null,
        },
      ],
      [attendu],
    );
    expect(resultat.lignes[0]?.statut).toBe("orpheline");
    expect(resultat.paiementsNonRetrouves).toHaveLength(1);
    expect(resultat.ecartBp).toBe(0);
  });

  it("ignore les paiements en espèces et ne consomme qu'une fois", () => {
    const especes = paiement({ mode: "especes" });
    const virement = paiement({ id: "p2", ref: "PAY-0002" });
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-15",
          libelle: "VIR 1",
          montantCentimes: 45000,
          reference: null,
        },
        {
          dateOperation: "2026-10-15",
          libelle: "VIR 2",
          montantCentimes: 45000,
          reference: null,
        },
      ],
      [especes, virement],
    );
    expect(resultat.lignes.map((ligne) => ligne.statut)).toEqual([
      "rapproche",
      "orpheline",
    ]);
    expect(resultat.paiementsNonRetrouves).toEqual([]);
    expect(resultat.attendusCentimes).toBe(45000);
  });

  it("choisit le paiement le plus proche en date quand le montant est identique", () => {
    const proche = paiement({ id: "proche", datePaiement: "2026-10-15" });
    const loin = paiement({ id: "loin", datePaiement: "2026-10-18" });
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-16",
          libelle: "VIR",
          montantCentimes: 45000,
          reference: null,
        },
      ],
      [proche, loin],
    );
    expect(resultat.lignes[0]?.paiementId).toBe("proche");
  });

  it("préfère la référence du paiement quand le libellé la contient", () => {
    const reference = paiement({
      id: "reference",
      reference: "REF-A",
      montantCentimes: 1000,
    });
    const autre = paiement({
      id: "autre",
      reference: "REF-B",
      montantCentimes: 1000,
    });
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-15",
          libelle: "RÈGLEMENT REF-A",
          montantCentimes: 1000,
          reference: null,
        },
      ],
      [reference, autre],
    );
    expect(resultat.lignes[0]?.paiementId).toBe("reference");
  });

  it("préfère la référence quand plusieurs candidates en portent une", () => {
    const a = paiement({ id: "a", reference: "REF-A", montantCentimes: 1000 });
    const b = paiement({ id: "b", reference: "REF-B", montantCentimes: 1000 });
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-15",
          libelle: "VIREMENT REF-B",
          montantCentimes: 1000,
          reference: null,
        },
      ],
      [a, b],
    );
    // b porte la seule référence présente dans le libellé : il l'emporte,
    // même si `a` est plus proche en date.
    expect(resultat.lignes[0]?.paiementId).toBe("b");
  });

  it("ignore un débit et ne le rapproche jamais", () => {
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-15",
          libelle: "RETOUR",
          montantCentimes: -5000,
          reference: null,
        },
      ],
      [paiement({ id: "p1", montantCentimes: 5000 })],
    );
    expect(resultat.lignes[0]?.statut).toBe("ignoree");
    expect(resultat.lignes[0]?.paiementId).toBeNull();
  });

  it("rend un écart nul quand le relevé ne porte aucun crédit", () => {
    const resultat = rapprocher([], [paiement({ id: "p1" })]);
    expect(resultat.ecartBp).toBe(0);
    expect(resultat.paiementsNonRetrouves).toHaveLength(1);
  });

  it("rapproche sans référence quand le paiement n'en porte pas", () => {
    const sansReference = paiement({
      id: "sans",
      reference: null,
      montantCentimes: 1000,
    });
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-15",
          libelle: "VIR",
          montantCentimes: 1000,
          reference: null,
        },
      ],
      [sansReference],
    );
    expect(resultat.lignes[0]?.paiementId).toBe("sans");
  });
});

describe("orphelines et période", () => {
  it("ne retient que les orphelines de plus de 7 jours", () => {
    const resultat = rapprocher(
      [
        {
          dateOperation: "2026-10-01",
          libelle: "VIEUX VIREMENT",
          montantCentimes: 1000,
          reference: null,
        },
        {
          dateOperation: "2026-10-24",
          libelle: "RÉCENT",
          montantCentimes: 2000,
          reference: null,
        },
      ],
      [],
    );
    const anciennes = orphelinesAnciennes(
      resultat.lignes,
      new Date("2026-10-25T12:00:00Z"),
    );
    expect(anciennes).toHaveLength(1);
    expect(anciennes[0]?.libelle).toBe("VIEUX VIREMENT");
  });

  it("accepte un délai personnalisé", () => {
    const lignes = [
      {
        dateOperation: "2026-10-20",
        libelle: "RÉCENT",
        montantCentimes: 1000,
        reference: null,
        statut: "orpheline" as const,
        paiementId: null,
      },
    ];
    expect(
      orphelinesAnciennes(lignes, new Date("2026-10-25T00:00:00Z"), 3),
    ).toHaveLength(1);
    expect(
      orphelinesAnciennes(lignes, new Date("2026-10-25T00:00:00Z"), 10),
    ).toHaveLength(0);
  });

  it("rend null pour une période vide", () => {
    expect(periodeReleve([])).toBeNull();
  });

  it("rend debut et fin pour une seule ligne", () => {
    expect(
      periodeReleve([
        {
          dateOperation: "2026-10-15",
          libelle: "Unique",
          montantCentimes: 1000,
          reference: null,
        },
      ]),
    ).toEqual({ debut: "2026-10-15", fin: "2026-10-15" });
  });
});