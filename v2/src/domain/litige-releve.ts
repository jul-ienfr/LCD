import { ErreurMetier } from "./erreurs";

export const MOTIFS_LITIGE = [
  "montant",
  "commission",
  "charges",
  "sejours",
  "autre",
] as const;

export type MotifLitige = (typeof MOTIFS_LITIGE)[number];

export const LIBELLES_MOTIF_LITIGE: Record<MotifLitige, string> = {
  montant: "Montant du relevé",
  commission: "Commission de mandat",
  charges: "Charges mensuelles",
  sejours: "Séjours ou nuits",
  autre: "Autre",
};

export const STATUTS_LITIGE = ["ouvert", "accepte", "refuse"] as const;

export type StatutLitige = (typeof STATUTS_LITIGE)[number];

export const LIBELLES_STATUT_LITIGE: Record<StatutLitige, string> = {
  ouvert: "Ouvert",
  accepte: "Accepté",
  refuse: "Refusé",
};

export const DESCRIPTION_LITIGE_MAX = 1_000;
export const RESOLUTION_LITIGE_MAX = 1_000;

export interface LitigeReleve {
  id: string;
  tenantId: string;
  releveId: string;
  proprietaireId: string;
  motif: MotifLitige;
  description: string;
  statut: StatutLitige;
  resolution: string | null;
  resoluLe: Date | null;
  resoluPar: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function motifLitigeValide(motif: string): motif is MotifLitige {
  return (MOTIFS_LITIGE as readonly string[]).includes(motif);
}

export function validerLitige(input: {
  motif: string;
  description: string;
}): { motif: MotifLitige; description: string } {
  if (!motifLitigeValide(input.motif)) {
    throw new ErreurMetier("LITIGE_INVALIDE", "Le motif du litige est invalide.");
  }
  const description = input.description.trim();
  if (description.length < 5) {
    throw new ErreurMetier(
      "LITIGE_INVALIDE",
      "Décrivez le désaccord en quelques mots.",
    );
  }
  if (description.length > DESCRIPTION_LITIGE_MAX) {
    throw new ErreurMetier(
      "LITIGE_INVALIDE",
      `La description est limitée à ${DESCRIPTION_LITIGE_MAX} caractères.`,
    );
  }
  return { motif: input.motif, description };
}

export function validerResolution(input: {
  statut: string;
  resolution: string;
}): { statut: Extract<StatutLitige, "accepte" | "refuse">; resolution: string } {
  if (input.statut !== "accepte" && input.statut !== "refuse") {
    throw new ErreurMetier(
      "LITIGE_INVALIDE",
      "La décision doit être « accepté » ou « refusé ».",
    );
  }
  const resolution = input.resolution.trim();
  if (resolution.length < 3) {
    throw new ErreurMetier(
      "LITIGE_INVALIDE",
      "Indiquez la décision prise.",
    );
  }
  if (resolution.length > RESOLUTION_LITIGE_MAX) {
    throw new ErreurMetier(
      "LITIGE_INVALIDE",
      `La résolution est limitée à ${RESOLUTION_LITIGE_MAX} caractères.`,
    );
  }
  return { statut: input.statut, resolution };
}

export interface ResumeLitiges {
  total: number;
  ouverts: number;
  acceptes: number;
  refuses: number;
  /** Litiges / relevés archivés ; `null` sans relevé. */
  tauxLitige: number | null;
  /** Délai moyen de résolution, en jours ; `null` sans litige résolu. */
  delaiMoyenJours: number | null;
}

export function resumerLitiges(
  litiges: readonly Pick<LitigeReleve, "statut" | "createdAt" | "resoluLe">[],
  nombreReleves: number,
): ResumeLitiges {
  const resolus = litiges.filter(
    (litige) => litige.statut !== "ouvert" && litige.resoluLe !== null,
  );
  const delais = resolus
    .map(
      (litige) =>
        (litige.resoluLe!.getTime() - litige.createdAt.getTime()) /
        86_400_000,
    )
    .filter((jours) => jours >= 0);
  return {
    total: litiges.length,
    ouverts: litiges.filter((litige) => litige.statut === "ouvert").length,
    acceptes: litiges.filter((litige) => litige.statut === "accepte").length,
    refuses: litiges.filter((litige) => litige.statut === "refuse").length,
    tauxLitige: nombreReleves > 0 ? litiges.length / nombreReleves : null,
    delaiMoyenJours:
      delais.length > 0
        ? Math.round(
            (delais.reduce((total, jours) => total + jours, 0) /
              delais.length) *
              10,
          ) / 10
        : null,
  };
}