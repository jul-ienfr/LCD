import type { Centimes } from "./pricing";
import type { TenantId } from "./tenant";

export type StatutCaution =
  | "attendue"
  | "recue"
  | "restituee"
  | "retenue";

export type ModeCaution = "virement" | "empreinte";
export type ModeAutorisationCaution = "standard" | "etendue";

export const TRANSITIONS_CAUTION: Record<StatutCaution, StatutCaution[]> = {
  attendue: ["recue"],
  recue: ["restituee", "retenue"],
  restituee: [],
  retenue: [],
};

export const LIBELLES_STATUT_CAUTION: Record<StatutCaution, string> = {
  attendue: "Attendue",
  recue: "Reçue",
  restituee: "Restituée",
  retenue: "Retenue partielle",
};

export interface Caution {
  id: string;
  tenantId: TenantId;
  reservationId: string;
  montantCentimes: Centimes;
  mode: ModeCaution;
  empreinteId: string | null;
  empreinteStatut: string | null;
  modeAutorisation?: ModeAutorisationCaution;
  expireLe?: Date | null;
  captureLe?: Date | null;
  renouveleeLe?: Date | null;
  montantCaptureCentimes: Centimes;
  statut: StatutCaution;
  dateReception: string | null;
  dateRestitution: string | null;
  montantRetenuCentimes: Centimes;
  motifRetenue: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function montantCautionValide(montantCentimes: number): boolean {
  return (
    Number.isInteger(montantCentimes) &&
    montantCentimes > 0 &&
    montantCentimes <= 10_000_000
  );
}

export function montantRetenuValide(
  montantRetenuCentimes: number,
  montantCautionCentimes: number,
): boolean {
  return (
    Number.isInteger(montantRetenuCentimes) &&
    montantRetenuCentimes > 0 &&
    montantRetenuCentimes <= montantCautionCentimes
  );
}

export type EcheanceRepriseCaution = "j30" | "j7";

export interface PlanificationRepriseCaution {
  /** L'autorisation expire avant le départ : il faut la remplacer. */
  requise: boolean;
  echeance: EcheanceRepriseCaution | null;
  /** Date à laquelle la reprise doit être proposée (AAAA-MM-JJ). */
  dateProchaine: string | null;
  expireAvantDepart: boolean;
}

const JOUR_MS = 86_400_000;

function ajouterJours(date: string, jours: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + jours * JOUR_MS)
    .toISOString()
    .slice(0, 10);
}

/**
 * Planifie la reprise d'une autorisation qui ne couvre pas le départ.
 *
 * Une empreinte bancaire ne s'étend pas : elle se remplace. On propose donc
 * la reprise à J-30 puis à J-7 avant le départ (et on la signale comme
 * requise dès qu'une des deux fenêtres est ouverte). Une autorisation qui
 * couvre le départ n'a rien à planifier.
 */
export function planifierRepriseCaution(input: {
  fin: string;
  expireLe?: Date | null;
  aujourdHui: string;
}): PlanificationRepriseCaution {
  const vide: PlanificationRepriseCaution = {
    requise: false,
    echeance: null,
    dateProchaine: null,
    expireAvantDepart: false,
  };
  if (!input.expireLe) return vide;
  const expire = input.expireLe.toISOString().slice(0, 10);
  if (expire >= input.fin) return vide;

  const j30 = ajouterJours(input.fin, -30);
  const j7 = ajouterJours(input.fin, -7);
  const aujourdHui = input.aujourdHui;

  if (aujourdHui >= j7) {
    return {
      requise: true,
      echeance: "j7",
      dateProchaine: aujourdHui,
      expireAvantDepart: true,
    };
  }
  if (aujourdHui >= j30) {
    return {
      requise: true,
      echeance: "j30",
      dateProchaine: aujourdHui,
      expireAvantDepart: true,
    };
  }
  return {
    requise: false,
    echeance: null,
    dateProchaine: j30,
    expireAvantDepart: true,
  };
}
