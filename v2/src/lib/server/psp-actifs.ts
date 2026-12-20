import { env } from "@/lib/env";
import { estPsp, PSPS, type Psp } from "@/lib/psp";

/** PSP activés par `PSP_ACTIFS`, limités à ceux qui ont un adaptateur. */
export function pspActifs(): Psp[] {
  const demandes = env.PSP_ACTIFS.split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(estPsp);
  return [...new Set(demandes)].filter((psp) => PSPS[psp].implemente);
}
