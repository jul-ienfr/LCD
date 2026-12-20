import type { AvisVoyageur } from "./avis-voyageur";

/**
 * Un rappel J+7 n'est envoyé que si l'invitation existe, qu'aucune note n'a
 * été déposée et qu'aucun rappel n'est déjà parti. Un avis reçu, publié ou
 * masqué ne relance jamais le voyageur.
 */
export function rappelAvisNecessaire(
  invitation: Pick<AvisVoyageur, "statut" | "rappelEnvoyeLe"> | null,
): boolean {
  if (!invitation) return false;
  return invitation.statut === "invite" && !invitation.rappelEnvoyeLe;
}
