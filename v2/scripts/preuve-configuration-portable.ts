/**
 * Preuve réelle de la configuration portable (spec 006, FR-059).
 *
 * Hors test unitaire : lit un espace réel, exporte sa configuration, importe
 * ce fichier dans un second espace jetable, puis vérifie le résultat en base.
 * Aucune écriture dans l'espace source.
 *
 * Usage :
 *   SOURCE_TENANT=<uuid> CIBLE_TENANT=<uuid> npx tsx scripts/preuve-configuration-portable.ts
 *
 * La cible doit être un espace de recette (jamais la production) : le script
 * y écrit des logements, des zones et la fiscalité.
 */
import { eq } from "drizzle-orm";
import { db } from "@/infrastructure/db/client";
import { logements, zonesOperationnelles } from "@/infrastructure/db/schema";
import {
  appliquerImport,
  exporterConfiguration,
  previsualiserImport,
} from "@/lib/server/configuration-portable";
import { validerConfiguration } from "@/domain/configuration-portable";

const source = process.env.SOURCE_TENANT?.trim();
const cible = process.env.CIBLE_TENANT?.trim();
if (!source || !cible) {
  console.error("SOURCE_TENANT et CIBLE_TENANT requis.");
  process.exit(1);
}
if (source === cible) {
  console.error("La cible doit être un espace distinct de la source.");
  process.exit(1);
}

const fichier = await exporterConfiguration(source);
console.log(
  `Export : ${fichier.logements.length} logements, ${fichier.zones.length} zones, fiscalité ${fichier.fiscal ? "présente" : "absente"}.`,
);

// Le fichier doit survivre à un aller-retour JSON (c'est ce que fait le
// navigateur) et repasser la validation.
const relu = validerConfiguration(JSON.stringify(fichier));
if (!relu.ok || !relu.valeur) {
  console.error("Le fichier exporté ne se revalide pas :", relu.erreurs);
  process.exit(1);
}
console.log("Aller-retour JSON + validation : OK");

const diff = await previsualiserImport(cible, relu.valeur);
console.log(
  `Aperçu sur la cible : ${diff.resume.crees} à créer, ${diff.resume.modifies} à modifier, ${diff.resume.inchanges} inchangés, ${diff.resume.zonesACreer} zones à créer.`,
);

const resultat = await appliquerImport(cible, relu.valeur, {
  appliquerFiscal: true,
  appliquerModules: false,
  appliquerReglages: false,
  creerLogementsInconnus: true,
});
console.log(
  `Import : appliqué=${resultat.applique} (${resultat.diff.resume.crees} créés, ${resultat.diff.resume.modifies} modifiés)${resultat.motif ? ` — ${resultat.motif}` : ""}.`,
);

// Vérification en base, sans passer par le service.
const codesCible = new Set(
  (
    await db
      .select({ code: logements.code })
      .from(logements)
      .where(eq(logements.tenantId, cible))
  ).map((ligne) => ligne.code),
);
const manquants = fichier.logements
  .map((logement) => logement.code)
  .filter((code) => !codesCible.has(code));
const zonesCible = new Set(
  (
    await db
      .select({ nom: zonesOperationnelles.nom })
      .from(zonesOperationnelles)
      .where(eq(zonesOperationnelles.tenantId, cible))
  ).map((ligne) => ligne.nom.toLowerCase()),
);
const zonesManquantes = fichier.zones
  .map((zone) => zone.nom)
  .filter((nom) => !zonesCible.has(nom.toLowerCase()));

// Rejouer le même import ne doit rien changer : l'opération est idempotente.
const diffApres = await previsualiserImport(cible, relu.valeur);
const rejoue = await appliquerImport(cible, relu.valeur, {
  appliquerFiscal: true,
  appliquerModules: false,
  appliquerReglages: false,
  creerLogementsInconnus: true,
});

console.log(
  `Après import : ${manquants.length} logement(s) manquant(s), ${zonesManquantes.length} zone(s) manquante(s).`,
);
console.log(
  `Rejeu : ${diffApres.resume.crees} à créer, ${diffApres.resume.modifies} à modifier, appliqué=${rejoue.applique}.`,
);

const ok =
  manquants.length === 0 &&
  zonesManquantes.length === 0 &&
  diffApres.resume.crees === 0 &&
  diffApres.resume.modifies === 0 &&
  !rejoue.applique;

console.log(ok ? "PREUVE VALIDÉE" : "PREUVE INVALIDÉE");
process.exit(ok ? 0 : 1);
