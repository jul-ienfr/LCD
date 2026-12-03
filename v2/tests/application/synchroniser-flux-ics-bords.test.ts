import { describe, expect, it } from "vitest";
import { EnregistrerFluxIcs } from "@/application/use-cases/enregistrer-flux-ics";
import { ImporterIcs, type ResultatImportIcs } from "@/application/use-cases/importer-ics";
import { SynchroniserFluxIcs } from "@/application/use-cases/synchroniser-flux-ics";
import {
  FluxIcsRepositoryMemoire,
  RecuperateurIcsMemoire,
} from "../helpers/flux-ics-repository-memoire";
import { ImportIcsRepositoryMemoire } from "../helpers/import-ics-repository-memoire";

const tenantId = "t-sync0001";
const logementId = "l-sync0002";

const ics = `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:flux-bords-1
DTSTART;VALUE=DATE:20270310
DTEND;VALUE=DATE:20270313
SUMMARY:Reserved
END:VEVENT
END:VCALENDAR
`;

function resultatAvecConflit(): ResultatImportIcs {
  return {
    total: 1,
    crees: 0,
    misAJour: 0,
    remplaces: 0,
    annules: 0,
    blocages: 0,
    deja: 0,
    conflits: 1,
    ignores: 0,
    conflitsDetails: [
      {
        ref: "resa-conflit",
        type: "reservation",
        debut: "2027-03-10",
        fin: "2027-03-13",
        avecRef: "resa-directe",
        avecType: "reservation",
        message: "Chevauchement avec une réservation directe.",
      },
    ],
    lignes: [],
  };
}

async function contexte() {
  const flux = new FluxIcsRepositoryMemoire();
  const imports = new ImportIcsRepositoryMemoire();
  const recuperateur = new RecuperateurIcsMemoire();
  recuperateur.reponse = ics;
  const importer = new ImporterIcs(imports);
  const synchroniser = new SynchroniserFluxIcs(flux, recuperateur, importer);
  const fluxCree = await new EnregistrerFluxIcs(flux).executer({
    tenantId,
    logementId,
    libelle: "Airbnb bords",
    url: "https://www.airbnb.fr/calendar/ical/456.ics",
  });
  return { flux, imports, recuperateur, synchroniser, fluxCree, importer };
}

describe("SynchroniserFluxIcs — chemins complémentaires", () => {
  it("refuse un flux introuvable", async () => {
    const { synchroniser } = await contexte();
    await expect(
      synchroniser.executer({ tenantId, fluxId: "absent", force: true }),
    ).rejects.toMatchObject({ code: "FLUX_ICS_INVALIDE" });
  });

  it("refuse un flux désactivé", async () => {
    const { flux, synchroniser, fluxCree } = await contexte();
    const stocke = await flux.trouverParId(tenantId, fluxCree.id);
    if (!stocke) throw new Error("flux absent");
    stocke.actif = false;
    await expect(
      synchroniser.executer({ tenantId, fluxId: fluxCree.id, force: true }),
    ).rejects.toMatchObject({ code: "FLUX_ICS_INVALIDE" });
  });

  it("conserve l'ETag courant quand la réponse n'en fournit pas", async () => {
    const { flux, recuperateur, synchroniser, fluxCree } = await contexte();
    recuperateur.etag = '"v-init"';
    await synchroniser.executer({ tenantId, fluxId: fluxCree.id, force: true });

    recuperateur.etag = null;
    recuperateur.reponse = ics.replace("flux-bords-1", "flux-bords-2");
    recuperateur.derniereModification = null;
    await synchroniser.executer({ tenantId, fluxId: fluxCree.id, force: true });

    const apres = await flux.trouverParId(tenantId, fluxCree.id);
    expect(apres?.etag).toBe('"v-init"');
  });

  it("conserve l'ETag courant sur une réponse 304 sans ETag", async () => {
    const { flux, recuperateur, synchroniser, fluxCree } = await contexte();
    recuperateur.etag = '"v-init"';
    await synchroniser.executer({ tenantId, fluxId: fluxCree.id, force: true });

    recuperateur.nonModifie = true;
    recuperateur.etag = null;
    recuperateur.statutHttp = 304;
    const resultat = await synchroniser.executer({
      tenantId,
      fluxId: fluxCree.id,
      force: true,
    });

    expect(resultat.nonModifie).toBe(true);
    const apres = await flux.trouverParId(tenantId, fluxCree.id);
    expect(apres?.etag).toBe('"v-init"');
  });

  it("transmet les conflits dans les détails de l'exécution", async () => {
    const { flux, synchroniser, fluxCree, importer } = await contexte();
    importer.executer = async () => resultatAvecConflit();

    const resultat = await synchroniser.executer({
      tenantId,
      fluxId: fluxCree.id,
      force: true,
    });

    expect(resultat.conflits).toBe(1);
    const runs = await flux.listerRuns(tenantId, fluxCree.id, 5);
    expect(runs[0]?.conflits).toBe(1);
    expect(runs[0]?.details).toMatchObject({
      conflits: [{ ref: "resa-conflit" }],
    });
  });

  it("journalise un message d'erreur non-Error et un statut HTTP absent", async () => {
    const { flux, recuperateur, synchroniser, fluxCree } = await contexte();
    recuperateur.erreur = "panne réseau" as unknown as Error;

    await expect(
      synchroniser.executer({ tenantId, fluxId: fluxCree.id, force: true }),
    ).rejects.toBe("panne réseau");

    const runs = await flux.listerRuns(tenantId, fluxCree.id, 5);
    expect(runs[0]?.statut).toBe("erreur");
    expect(runs[0]?.statutHttp).toBeNull();
    expect(runs[0]?.message).toBe("panne réseau");
  });

  it("extrait un statut HTTP 503 du message d'erreur", async () => {
    const { flux, recuperateur, synchroniser, fluxCree } = await contexte();
    recuperateur.erreur = new Error("Échec amont : HTTP 503 Service Unavailable");

    await expect(
      synchroniser.executer({ tenantId, fluxId: fluxCree.id, force: true }),
    ).rejects.toThrow("HTTP 503");

    const runs = await flux.listerRuns(tenantId, fluxCree.id, 5);
    expect(runs[0]?.statutHttp).toBe(503);
  });

  it("tronque à 500 caractères le message d'erreur journalisé", async () => {
    const { flux, recuperateur, synchroniser, fluxCree } = await contexte();
    recuperateur.erreur = new Error("e".repeat(800));

    await expect(
      synchroniser.executer({ tenantId, fluxId: fluxCree.id, force: true }),
    ).rejects.toThrow();
    const apres = await flux.trouverParId(tenantId, fluxCree.id);
    expect(apres?.dernierMessage).toHaveLength(500);
  });
});
