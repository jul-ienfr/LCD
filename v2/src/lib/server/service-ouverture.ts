/**
 * Point d'entrée unique de l'ouverture d'une porte depuis LCD (spec 007).
 *
 * La route API (`POST /api/portes/ouvrir`) et l'écran `/hote/portes` appellent
 * cette fonction. Sans elle, la règle « le logement appartient au tenant » et
 * la résolution de la box seraient dupliquées, et pourraient diverger : c'est
 * exactement ce que le contrat interdit.
 *
 * Ordre imposé par `contracts/ouverture.contract.md` : autorisation tenant,
 * résolution de la box, puis appel du service d'ouverture, qui refuse lui-même
 * avant tout réseau si le couple (logement, porte) n'est pas autorisé.
 */

import { creerOuvrirPorte } from "@/application/services/ouvrir-porte";
import type { ResultatOuverture } from "@/domain/portes/porte";
import { creerRuntimeBox } from "@/infrastructure/adapters/runtime-box-http";
import { DrizzlePortesRepository } from "@/infrastructure/db/repositories/portes-repository";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { JournalOuvertureDrizzle } from "@/lib/server/journal-ouverture";
import { resoudreBox } from "@/lib/server/sites-config";

export interface DemandeOuvertureLcd {
  tenantId: string;
  logementId: string;
  porteId: string;
  confirme: boolean;
  source: "manuel" | "automation";
  acteur: string;
}

/** Ce que l'appelant doit distinguer : un refus métier, ou un tenant erroné. */
export type ResultatOuvertureLcd =
  | { type: "resultat"; resultat: ResultatOuverture }
  | { type: "hors_tenant" };

export async function ouvrirDepuisLcd(
  demande: DemandeOuvertureLcd,
): Promise<ResultatOuvertureLcd> {
  const portes = new DrizzlePortesRepository();
  const { tenantId, logementId, porteId } = demande;

  // Le logement doit appartenir au tenant de la session : refus avant tout.
  const codeLogement = await portes.codeLogement(tenantId, logementId);
  if (codeLogement === null) {
    return { type: "hors_tenant" };
  }

  // La box du site doit être résolue : table `lcd_sites` d'abord, environnement
  // en repli transitoire (FR-017). Sans box, l'échec est enregistré comme tel.
  const porte = await portes.trouverPorte(tenantId, porteId);
  if (porte) {
    const site = await portes.trouverSite(tenantId, porte.siteId);
    const box = site ? await resoudreBox(tenantId, site.boxId) : null;
    if (!box) {
      return {
        type: "resultat",
        resultat: {
          outcome: "failed",
          reason: "box_injoignable",
          porteCode: porte.code,
          logementCode: codeLogement,
          boxId: site?.boxId ?? null,
          dureeMs: 0,
        },
      };
    }
  }

  const ouvrirPorte = creerOuvrirPorte({
    portes,
    box: creerRuntimeBox(env.BOX_RUNTIME_CONFIG),
    journal: new JournalOuvertureDrizzle(),
  });

  try {
    return {
      type: "resultat",
      resultat: await ouvrirPorte({
        tenantId,
        logementId,
        porteId,
        confirme: demande.confirme,
        source: demande.source,
        acteur: demande.acteur,
      }),
    };
  } catch (erreur) {
    // Une erreur technique (base indisponible, bug) ne doit pas laisser
    // croire à une ouverture : on la remonte comme un échec, jamais comme
    // un succès, et l'appelant l'enregistre.
    logErreur("portes.ouvrir", erreur, { tenantId, porteId });
    return {
      type: "resultat",
      resultat: {
        outcome: "failed",
        reason: "garde_refusee",
        porteCode: porte?.code ?? null,
        logementCode: codeLogement,
        boxId: null,
        dureeMs: 0,
      },
    };
  }
}