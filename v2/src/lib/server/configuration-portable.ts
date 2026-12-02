/**
 * Lecture et application de la configuration portable (spec 006, FR-059).
 *
 * Deux opérations, une seule règle : ce qui n'est pas un réglage ne voyage
 * pas. L'export ne lit que les tables de configuration ; l'import n'écrit que
 * les champs décrits par `@/domain/configuration-portable`, dans une
 * transaction unique — un fichier refusé n'écrit rien.
 *
 * Ce qui est **volontairement exclu** de l'export :
 *  - utilisateurs (nom, e-mail, téléphone, rôle) : données personnelles ;
 *  - mot de passe Wi-Fi, codes d'accès, instructions d'arrivée : secrets ;
 *  - réservations, factures, paiements, messages : données métier ;
 *  - clés API, webhooks, secrets : identifiants propres à une installation ;
 *  - apparence globale (thème publié) : propriété de la plateforme, pas d'un
 *    espace — elle a son propre export/aperçu signé (`/supervision/apparence`).
 */

import { and, eq } from "drizzle-orm";
import {
  calculerDiff,
  diffSansEffet,
  FORMAT_CONFIGURATION,
  OPTIONS_IMPORT_DEFAUT,
  VERSION_CONFIGURATION,
  type ConfigurationPortable,
  type DiffConfiguration,
  type EtatCible,
  type FiscalConfiguration,
  type LogementConfiguration,
  type OptionsImport,
  type ZoneConfiguration,
} from "@/domain/configuration-portable";
import { withTenant } from "@/infrastructure/db/client";
import {
  logements,
  parametresFiscaux,
  tenants,
  zonesOperationnelles,
} from "@/infrastructure/db/schema";
import {
  ecrireCadenceTache,
  lireCadencesTaches,
} from "@/lib/server/cadences-taches";
import {
  ecrireReglesEscalade,
  lireReglesEscalade,
} from "@/lib/server/regles-escalade";
import {
  ecrireSeuilsAlerte,
  lireSeuilsAlerte,
} from "@/lib/server/seuils-alerte";
import { flagsTenant } from "@/lib/server/modules-tenant";
import { logErreur, logInfo } from "@/lib/logger";

/** Construit le fichier de configuration d'un espace. */
export async function exporterConfiguration(tenantId: string): Promise<ConfigurationPortable> {
  const [espace] = await withTenant(tenantId, (tx) =>
    tx
      .select({
        slug: tenants.slug,
        nom: tenants.nom,
        nature: tenants.nature,
        regime: tenants.regime,
        tva: tenants.tva,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1),
  );

  const [listeLogements, listeZones, fiscal] = await Promise.all([
    withTenant(tenantId, (tx) =>
      tx
        .select({
          code: logements.code,
          nom: logements.nom,
          bufferJours: logements.bufferJours,
          cutoffJours: logements.cutoffJours,
          strategiePrix: logements.strategiePrix,
          guideLangueDefaut: logements.guideLangueDefaut,
          zoneId: logements.zoneId,
          statut: logements.statut,
        })
        .from(logements)
        .where(eq(logements.tenantId, tenantId))
        .orderBy(logements.code),
    ),
    withTenant(tenantId, (tx) =>
      tx
        .select({
          id: zonesOperationnelles.id,
          nom: zonesOperationnelles.nom,
          couleur: zonesOperationnelles.couleur,
          description: zonesOperationnelles.description,
        })
        .from(zonesOperationnelles)
        .where(eq(zonesOperationnelles.tenantId, tenantId))
        .orderBy(zonesOperationnelles.nom),
    ),
    withTenant(tenantId, (tx) =>
      tx
        .select()
        .from(parametresFiscaux)
        .where(eq(parametresFiscaux.tenantId, tenantId))
        .limit(1),
    ),
  ]);

  const nomZoneParId = new Map(listeZones.map((zone) => [zone.id, zone.nom]));

  const [seuils, cadences, escalade, flags] = await Promise.all([
    lireSeuilsAlerte(),
    lireCadencesTaches(),
    lireReglesEscalade(),
    flagsTenant(tenantId),
  ]);

  const fiscalBrut = fiscal[0] ?? null;

  return {
    format: FORMAT_CONFIGURATION,
    version: VERSION_CONFIGURATION,
    exporteLe: new Date().toISOString(),
    source: espace ? { slug: espace.slug, nom: espace.nom } : null,
    espaces: espace
      ? { nature: espace.nature, regime: espace.regime, tva: espace.tva }
      : undefined,
    fiscal: fiscalBrut
      ? {
          tauxTvaBp: fiscalBrut.tauxTvaBp,
          taxeSejourNuitPersonneCentimes:
            fiscalBrut.taxeSejourNuitPersonneCentimes,
          taxeSejourPlafondCentimes: fiscalBrut.taxeSejourPlafondCentimes,
          prefixeFacture: fiscalBrut.prefixeFacture,
          mentionsLegales: fiscalBrut.mentionsLegales,
        }
      : null,
    zones: listeZones.map<ZoneConfiguration>((zone) => ({
      nom: zone.nom,
      couleur: zone.couleur,
      description: zone.description,
    })),
    logements: listeLogements.map<LogementConfiguration>((logement) => ({
      code: logement.code,
      nom: logement.nom,
      bufferJours: logement.bufferJours,
      cutoffJours: logement.cutoffJours,
      strategiePrix: logement.strategiePrix,
      guideLangueDefaut: logement.guideLangueDefaut,
      zone: logement.zoneId ? (nomZoneParId.get(logement.zoneId) ?? null) : null,
    })),
    reglages: {
      seuilsAlerte: seuils,
      cadencesTaches: cadences,
      reglesEscalade: escalade,
    },
    modules: Object.fromEntries(
      Object.entries(flags ?? {}).filter(([, actif]) => actif === true),
    ),
  };
}

/** État actuel d'un espace, dans la forme comparable du fichier. */
export async function etatCible(tenantId: string): Promise<EtatCible> {
  const configuration = await exporterConfiguration(tenantId);
  return {
    logements: Object.fromEntries(
      configuration.logements.map((logement) => [logement.code, logement]),
    ),
    zones: configuration.zones.map((zone) => zone.nom),
    fiscal: configuration.fiscal,
    modules: configuration.modules,
  };
}

/** Diff entre un fichier validé et l'état actuel de l'espace. */
export async function previsualiserImport(
  tenantId: string,
  fichier: ConfigurationPortable,
): Promise<DiffConfiguration> {
  return calculerDiff(fichier, await etatCible(tenantId));
}

export interface ResultatImport {
  diff: DiffConfiguration;
  applique: boolean;
  motif?: string;
}

/**
 * Applique un fichier validé. Une seule transaction : toute erreur annule
 * l'import entier. Les options permettent de ne pas toucher la fiscalité, les
 * modules ou les réglages de plateforme (par défaut : logements et zones
 * seulement, plus la fiscalité).
 */
export async function appliquerImport(
  tenantId: string,
  fichier: ConfigurationPortable,
  options: OptionsImport = {},
  acteurEmail: string | null = null,
): Promise<ResultatImport> {
  const choix = { ...OPTIONS_IMPORT_DEFAUT, ...options };
  const diff = await previsualiserImport(tenantId, fichier);

  if (diffSansEffet(diff)) {
    return { diff, applique: false, motif: "Aucun changement à appliquer." };
  }

  const cible = await etatCible(tenantId);
  const codesManquants = fichier.logements
    .filter((logement) => !cible.logements[logement.code])
    .map((logement) => logement.code);
  if (!choix.creerLogementsInconnus && codesManquants.length > 0) {
    return {
      diff,
      applique: false,
      motif: `Import strict : logements absents de l’espace (${codesManquants.join(", ")}).`,
    };
  }

  await withTenant(tenantId, async (tx) => {
    // Zones : création des zones citées, puis table nom → id.
    const zonesExistantes = await tx
      .select({ id: zonesOperationnelles.id, nom: zonesOperationnelles.nom })
      .from(zonesOperationnelles)
      .where(eq(zonesOperationnelles.tenantId, tenantId));
    const idZone = new Map(
      zonesExistantes.map((zone) => [zone.nom.toLowerCase(), zone.id]),
    );
    for (const zone of fichier.zones) {
      if (idZone.has(zone.nom.toLowerCase())) continue;
      const [creee] = await tx
        .insert(zonesOperationnelles)
        .values({
          tenantId,
          nom: zone.nom,
          couleur: zone.couleur,
          description: zone.description,
        })
        .returning({ id: zonesOperationnelles.id });
      if (creee) idZone.set(zone.nom.toLowerCase(), creee.id);
    }

    // Logements : mise à jour par `code`, création si absent et autorisé.
    for (const entrant of fichier.logements) {
      const zoneId = entrant.zone
        ? (idZone.get(entrant.zone.toLowerCase()) ?? null)
        : null;
      const existant = cible.logements[entrant.code];
      if (existant) {
        const change = diff.logements.find(
          (ligne) => ligne.code === entrant.code && ligne.action === "modifier",
        );
        if (!change) continue;
        await tx
          .update(logements)
          .set({
            nom: entrant.nom,
            bufferJours: entrant.bufferJours,
            cutoffJours: entrant.cutoffJours,
            strategiePrix: entrant.strategiePrix,
            guideLangueDefaut: entrant.guideLangueDefaut,
            zoneId,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(logements.tenantId, tenantId),
              eq(logements.code, entrant.code),
            ),
          );
      } else if (choix.creerLogementsInconnus) {
        await tx.insert(logements).values({
          tenantId,
          code: entrant.code,
          nom: entrant.nom,
          bufferJours: entrant.bufferJours,
          cutoffJours: entrant.cutoffJours,
          strategiePrix: entrant.strategiePrix,
          guideLangueDefaut: entrant.guideLangueDefaut,
          zoneId,
        });
      }
    }

    // Fiscalité : remplacement complet du bloc si demandé et présent.
    if (choix.appliquerFiscal && fichier.fiscal && diff.fiscalChange) {
      const fiscal: FiscalConfiguration = fichier.fiscal;
      await tx
        .insert(parametresFiscaux)
        .values({
          tenantId,
          tauxTvaBp: fiscal.tauxTvaBp,
          taxeSejourNuitPersonneCentimes:
            fiscal.taxeSejourNuitPersonneCentimes,
          taxeSejourPlafondCentimes: fiscal.taxeSejourPlafondCentimes,
          prefixeFacture: fiscal.prefixeFacture,
          mentionsLegales: fiscal.mentionsLegales,
        })
        .onConflictDoUpdate({
          target: parametresFiscaux.tenantId,
          set: {
            tauxTvaBp: fiscal.tauxTvaBp,
            taxeSejourNuitPersonneCentimes:
              fiscal.taxeSejourNuitPersonneCentimes,
            taxeSejourPlafondCentimes: fiscal.taxeSejourPlafondCentimes,
            prefixeFacture: fiscal.prefixeFacture,
            mentionsLegales: fiscal.mentionsLegales,
            updatedAt: new Date(),
          },
        });
    }

    // Modules : un `true` ouvre, un `false` ferme (décision explicite).
    if (choix.appliquerModules && diff.modulesChanges.length > 0) {
      const flags = { ...(cible.modules as Record<string, boolean>) };
      for (const changement of diff.modulesChanges) {
        flags[changement.module] = changement.apres;
      }
      await tx
        .update(tenants)
        .set({ flags, updatedAt: new Date() })
        .where(eq(tenants.id, tenantId));
    }
  });

  // Réglages de plateforme : hors transaction tenant (table plateforme), donc
  // après coup et seulement si explicitement demandé.
  if (choix.appliquerReglages && fichier.reglages) {
    try {
      if (fichier.reglages.seuilsAlerte) {
        await ecrireSeuilsAlerte(fichier.reglages.seuilsAlerte);
      }
      for (const [nom, minutes] of Object.entries(
        fichier.reglages.cadencesTaches ?? {},
      )) {
        await ecrireCadenceTache(nom, minutes);
      }
      if (fichier.reglages.reglesEscalade) {
        await ecrireReglesEscalade({
          delaiPremiereReponseMinutes:
            fichier.reglages.reglesEscalade.delaiPremiereReponseMinutes,
          motsClesUrgence: fichier.reglages.reglesEscalade.motsClesUrgence
            ? [...fichier.reglages.reglesEscalade.motsClesUrgence]
            : undefined,
        });
      }
    } catch (erreur) {
      // Les réglages de plateforme sont un plus : leur échec ne défait pas
      // l'import des logements déjà validé, mais il est journalisé.
      logErreur("configuration-portable.reglages", erreur, { tenantId });
    }
  }

  logInfo("configuration-portable.import", {
    tenantId,
    acteur: acteurEmail,
    crees: diff.resume.crees,
    modifies: diff.resume.modifies,
    zonesCreees: diff.resume.zonesACreer,
  });

  return { diff, applique: true };
}
