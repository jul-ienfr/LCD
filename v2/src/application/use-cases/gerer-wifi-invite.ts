/**
 * Use case — Wi-Fi invité d'un séjour sur la box opérateur.
 *
 * Orchestration hexagonale :
 * 1. Domaine `wifi-invite.ts` : durée de validité, clé encore valable,
 *    référence stable de rotation.
 * 2. Port `WifiInvitePort` : création / révocation de la clé sur la box.
 * 3. Repli : si la box est absente ou en panne, on conserve la clé déjà
 *    enregistrée dans le guide — une panne ne bloque jamais l'arrivée.
 *
 * Persistance : l'appelant écrit la clé retournée dans `logements.wifi_*`
 * (et, à terme, `externalId`/`expireLe` via une migration expand/contract).
 * Aucune écriture n'est faite ici : le use case reste testable sans base.
 */
import type {
  CleInvite,
  WifiInvitePort,
} from "../ports/wifi-invite";
import {
  cleEncoreValable,
  dureeCleHeures,
  refRotationWifi,
} from "@/domain/wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";

export interface EntreeGererWifiInvite {
  logementId: string;
  /** Jour de départ (AAAA-MM-JJ) : borne la durée de la clé. */
  depart: string;
  /** Libellé lisible côté box (défaut : `LCD <logementId>`). */
  libelle?: string;
  /** SSID actuellement enregistré pour le logement (guide). */
  ssidActuel?: string | null;
  /** Clé actuellement enregistrée pour le logement (guide). */
  cleActuelle?: string | null;
  /** Expiration connue de la clé actuelle (ISO), si persistée. */
  expireActuelle?: string | null;
  /** Identifiant box de la clé actuelle, pour révocation. */
  externalIdActuel?: string | null;
  /** Durée explicite en heures ; sinon calculée depuis `depart`. */
  dureeHeures?: number;
  /** Nombre max d'appareils invités (0 = défaut de la box). */
  maxAppareils?: number;
}

export type ResultatGererWifiInvite =
  | {
      statut: "rotation";
      cle: string;
      ssid: string;
      expireLe: string;
      externalId: string;
      ref: string;
    }
  | {
      statut: "conservee";
      cle: string;
      ssid: string;
      expireLe: string | null;
      externalId: string | null;
      motif: "encore_valable" | "box_indisponible";
      ref: string;
    }
  | {
      statut: "repli_manuel";
      motif: "box_indisponible" | "configuration_incomplete";
      ref: string;
    };

export class GererWifiInvite {
  constructor(private readonly box: WifiInvitePort | null) {}

  async executer(
    input: EntreeGererWifiInvite,
  ): Promise<ResultatGererWifiInvite> {
    const ref = refRotationWifi(input.logementId, input.depart);
    const dureeHeures = this.duree(input);
    const ssidActuel = input.ssidActuel?.trim() || null;
    const cleActuelle = input.cleActuelle?.trim() || null;

    const conserver = (
      motif: "encore_valable" | "box_indisponible",
    ): ResultatGererWifiInvite =>
      cleActuelle && ssidActuel
        ? {
            statut: "conservee",
            cle: cleActuelle,
            ssid: ssidActuel,
            expireLe: input.expireActuelle ?? null,
            externalId: input.externalIdActuel ?? null,
            motif,
            ref,
          }
        : {
            statut: "repli_manuel",
            motif: "configuration_incomplete",
            ref,
          };

    // 1. Aucune box configurée : on garde la clé du guide.
    if (!this.box) return conserver("box_indisponible");

    // 2. Clé encore valable : pas de rotation inutile.
    if (
      cleActuelle &&
      ssidActuel &&
      cleEncoreValable({ expireLe: input.expireActuelle ?? null })
    ) {
      return conserver("encore_valable");
    }

    // 3. Box joignable ? Sinon, repli sans bloquer l'arrivée.
    if (!(await this.box.estDisponible())) {
      return conserver("box_indisponible");
    }

    // 4. Création d'abord : si elle échoue, l'ancienne clé reste valable.
    let nouvelle: CleInvite;
    try {
      nouvelle = await this.box.creerCle({
        dureeHeures,
        maxAppareils: input.maxAppareils,
        libelle: input.libelle?.trim() || `LCD ${input.logementId}`,
      });
    } catch {
      return conserver("box_indisponible");
    }

    // 5. Révocation de l'ancienne clé, au mieux : un échec ne perd pas la
    //    nouvelle clé (elle expirera d'elle-même côté box).
    if (input.externalIdActuel) {
      try {
        await this.box.revoquerCle({ externalId: input.externalIdActuel });
      } catch {
        // Best-effort : la clé précédente expirera sans action.
      }
    }

    return {
      statut: "rotation",
      cle: nouvelle.cle,
      ssid: nouvelle.ssid || ssidActuel || "",
      expireLe: nouvelle.expireLe ?? this.expiration(dureeHeures),
      externalId: nouvelle.externalId,
      ref,
    };
  }

  private duree(input: EntreeGererWifiInvite): number {
    if (input.dureeHeures !== undefined) {
      if (!Number.isFinite(input.dureeHeures) || input.dureeHeures <= 0) {
        throw new ErreurMetier(
          "WIFI_INVITE_INVALIDE",
          `Durée invalide : ${input.dureeHeures}.`,
        );
      }
      return input.dureeHeures;
    }
    return dureeCleHeures({ depart: input.depart });
  }

  private expiration(dureeHeures: number): string {
    return new Date(Date.now() + dureeHeures * 3_600_000).toISOString();
  }
}
