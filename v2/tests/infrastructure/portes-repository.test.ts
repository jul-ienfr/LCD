/**
 * Intégration réelle (spec 007) — les deux topologies sur le même schéma.
 *
 * Ces tests parlent à PostgreSQL : ils prouvent SC-002, SC-005, SC-006 et
 * SC-007 sur les vraies tables et la vraie politique RLS, pas sur des mocks.
 * Ils sont ignorés si la base n'est pas joignable.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "@/infrastructure/db/client";
import { DrizzlePortesRepository } from "@/infrastructure/db/repositories/portes-repository";

let baseDisponible = true;
const suffixe = `t${Date.now().toString(36)}`;
const tenantA = crypto.randomUUID();
const tenantB = crypto.randomUUID();

const repo = new DrizzlePortesRepository();

// Identifiants créés dans beforeAll, lus par un accesseur typé : le compilateur
// ne peut pas savoir qu'ils sont remplis, l'accès échoue explicitement sinon.
const ids: Record<string, string> = {};
function id(cle: string): string {
  const valeur = ids[cle];
  if (!valeur) throw new Error(`identifiant ${cle} non créé dans beforeAll`);
  return valeur;
}

async function creerTenant(tenantId: string, nom: string) {
  await sql`INSERT INTO tenants (id, slug, nom) VALUES (${tenantId}, ${`${nom}-${suffixe}`}, ${nom})`;
}

async function creerLogement(tenantId: string, code: string): Promise<string> {
  const rows = await sql<{ id: string }[]>`
    INSERT INTO logements (tenant_id, code, nom)
    VALUES (${tenantId}, ${code}, ${code})
    RETURNING id
  `;
  const row = rows[0];
  if (!row) throw new Error(`logement ${code} non créé`);
  return row.id;
}

// La base peut être lente quand toute la suite tourne en parallèle : le crochet
// a besoin de plus que les 10 s par défaut, sinon l'échec ressemble à une
// panne de schéma alors qu'il n'y en a pas.
const DELAI_HOOK = 60_000;

beforeAll(async () => {
  try {
    await sql`SELECT 1`;
    // Une base joignable mais non migrée n'est pas un terrain de test : sans
    // ce garde, la suite échoue sur `relation "tenants" does not exist` au
    // lieu de s'ignorer, ce qui rend la CI rouge pour une mauvaise raison.
    const [schema] = await sql<{ presente: boolean }[]>`
      SELECT to_regclass('public.tenants') IS NOT NULL AS presente
    `;
    if (!schema?.presente) {
      baseDisponible = false;
      return;
    }
  } catch {
    baseDisponible = false;
    return;
  }

  await creerTenant(tenantA, "Portes A");
  await creerTenant(tenantB, "Portes B");

  ids.log1 = await creerLogement(tenantA, "log1");
  ids.log2 = await creerLogement(tenantA, "log2");
  ids.log3 = await creerLogement(tenantA, "log3");
  ids.logB = await creerLogement(tenantB, "logB");

  // Site A : un hall partagé + un intercom de logement (topologie mixte).
  const siteA = await repo.creerSite({
    tenantId: tenantA,
    code: "site_a",
    nom: "Site A",
    boxId: "box-a",
    baseUrl: "https://ha.a.test",
  });
  if (!siteA.ok) throw new Error("site A");
  ids.siteA = siteA.valeur.id;

  const intercomHall = await repo.creerIntercom({
    tenantId: tenantA,
    siteId: ids.siteA,
    deviceApiId: 1001,
    kind: "audio",
    libelle: "Hall",
  });
  if (!intercomHall.ok) throw new Error("intercom hall");
  ids.intercomHall = intercomHall.valeur.id;

  const intercom1 = await repo.creerIntercom({
    tenantId: tenantA,
    siteId: ids.siteA,
    deviceApiId: 1002,
    kind: "video",
    libelle: "Log1",
  });
  if (!intercom1.ok) throw new Error("intercom log1");
  ids.intercom1 = intercom1.valeur.id;

  const porteHall = await repo.creerPorte({
    tenantId: tenantA,
    siteId: ids.siteA,
    intercomId: ids.intercomHall,
    code: "hall",
    type: "gache_immeuble",
    scriptCible: "unlock_front",
  });
  if (!porteHall.ok) throw new Error("porte hall");
  ids.porteHall = porteHall.valeur.id;

  const porteLog1 = await repo.creerPorte({
    tenantId: tenantA,
    siteId: ids.siteA,
    intercomId: ids.intercom1,
    code: "log1_porte",
    type: "gache_logement",
    scriptCible: "unlock_front",
  });
  if (!porteLog1.ok) throw new Error("porte log1");
  ids.porteLog1 = porteLog1.valeur.id;

  // Porte sans Ring (US6) : aucun intercom, un script de relais.
  const porteShelly = await repo.creerPorte({
    tenantId: tenantA,
    siteId: ids.siteA,
    intercomId: null,
    code: "portail",
    type: "portail",
    scriptCible: "relais_shelly",
  });
  if (!porteShelly.ok) throw new Error("porte shelly");
  ids.porteShelly = porteShelly.valeur.id;

  // Site B : isolation.
  const siteB = await repo.creerSite({
    tenantId: tenantB,
    code: "site_b",
    nom: "Site B",
    boxId: "box-b",
    baseUrl: "https://ha.b.test",
  });
  if (!siteB.ok) throw new Error("site B");
  ids.siteB = siteB.valeur.id;
}, DELAI_HOOK);

afterAll(async () => {
  if (!baseDisponible) return;
  // Les suppressions en cascade nettoient sites, intercoms, portes, liens.
  await sql`DELETE FROM tenants WHERE id IN (${tenantA}, ${tenantB})`;
});

describe("portes — intégration PostgreSQL", () => {
  it("crée un site, un intercom et une porte, et les relit", async () => {
    if (!baseDisponible) return;
    const sites = await repo.listerSites(tenantA);
    expect(sites.map((s) => s.code)).toContain("site_a");

    const intercoms = await repo.listerIntercoms(tenantA, id("siteA"));
    expect(intercoms.map((i) => i.deviceApiId).sort()).toEqual([1001, 1002]);
  });

  it("refuse un device_api_id dupliqué sur le même site (FR-005)", async () => {
    if (!baseDisponible) return;
    const doublon = await repo.creerIntercom({
      tenantId: tenantA,
      siteId: id("siteA"),
      deviceApiId: 1001,
      kind: "audio",
      libelle: "Doublon",
    });
    expect(doublon).toEqual({ ok: false, erreur: "device_deja_pris" });
  });

  it("topologie « Ring par site » : un hall partagé par 2 logements (SC-002)", async () => {
    if (!baseDisponible) return;
    const assoc = await repo.associer(tenantA, id("porteHall"), [
      id("log1"),
      id("log2"),
    ]);
    expect(assoc).toEqual({ ok: true, logements: ["log1", "log2"] });

    const pourLog1 = await repo.listerPourLogement(tenantA, id("log1"));
    expect(pourLog1.map((p) => p.porte.code)).toEqual(["hall"]);

    // log3 n'est pas associé : il ne voit rien.
    const pourLog3 = await repo.listerPourLogement(tenantA, id("log3"));
    expect(pourLog3).toEqual([]);
  });

  it("topologie « Ring par logement » : visibilité croisée nulle (SC-005)", async () => {
    if (!baseDisponible) return;
    await repo.associer(tenantA, id("porteLog1"), [id("log1")]);

    const pourLog1 = await repo.listerPourLogement(tenantA, id("log1"));
    const pourLog2 = await repo.listerPourLogement(tenantA, id("log2"));

    expect(pourLog1.map((p) => p.porte.code)).toEqual(["hall", "log1_porte"]);
    expect(pourLog2.map((p) => p.porte.code)).toEqual(["hall"]);
  });

  it("ajouter un 3ᵉ logement au hall ne demande aucune modification de code (SC-007)", async () => {
    if (!baseDisponible) return;
    await repo.associer(tenantA, id("porteHall"), [
      id("log1"),
      id("log2"),
      id("log3"),
    ]);
    const pourLog3 = await repo.listerPourLogement(tenantA, id("log3"));
    expect(pourLog3.map((p) => p.porte.code)).toEqual(["hall"]);
  });

  it("résout un couple autorisé et refuse un couple non autorisé (FR-008)", async () => {
    if (!baseDisponible) return;
    const ok = await repo.resoudre(tenantA, id("log1"), id("porteHall"));
    expect(ok?.porte.code).toBe("hall");
    expect(ok?.site.boxId).toBe("box-a");
    expect(ok?.deviceApiId).toBe(1001);

    // log2 n'est pas associé à la porte du logement 1.
    const refuse = await repo.resoudre(tenantA, id("log2"), id("porteLog1"));
    expect(refuse).toBeNull();
  });

  it("résout une porte sans intercom (US6)", async () => {
    if (!baseDisponible) return;
    await repo.associer(tenantA, id("porteShelly"), [id("log1")]);
    const ok = await repo.resoudre(tenantA, id("log1"), id("porteShelly"));
    expect(ok?.porte.scriptCible).toBe("relais_shelly");
    expect(ok?.deviceApiId).toBeNull();
  });

  it("ne franchit jamais la frontière de tenant (SC-006)", async () => {
    if (!baseDisponible) return;
    // Le tenant B tente de résoudre une porte de A avec son propre logement.
    const croise = await repo.resoudre(tenantB, id("logB"), id("porteHall"));
    expect(croise).toBeNull();

    // Et d'associer un logement de A à une porte de B.
    const assoc = await repo.associer(tenantB, id("porteHall"), [id("log1")]);
    expect(assoc).toEqual({ ok: false, erreur: "porte_inconnue" });

    const sitesB = await repo.listerSites(tenantB);
    expect(sitesB.map((s) => s.code)).toEqual(["site_b"]);
  });

  it("remplace totalement les autorisations d'une porte", async () => {
    if (!baseDisponible) return;
    await repo.associer(tenantA, id("porteShelly"), [id("log1")]);
    await repo.associer(tenantA, id("porteShelly"), [id("log2")]);
    const pourLog1 = await repo.listerPourLogement(tenantA, id("log1"));
    expect(pourLog1.map((p) => p.porte.code)).not.toContain("portail");
    const pourLog2 = await repo.listerPourLogement(tenantA, id("log2"));
    expect(pourLog2.map((p) => p.porte.code)).toContain("portail");
  });

  it("une liste vide rend la porte inutilisée sans la supprimer", async () => {
    if (!baseDisponible) return;
    const assoc = await repo.associer(tenantA, id("porteShelly"), []);
    expect(assoc).toEqual({ ok: true, logements: [] });
    const inventaire = await repo.listerInventaire(tenantA);
    const portail = inventaire.find((p) => p.porte.code === "portail");
    expect(portail).toBeDefined();
    expect(portail?.logements).toEqual([]);
  });
});
