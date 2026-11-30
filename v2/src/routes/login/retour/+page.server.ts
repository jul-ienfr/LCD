import { redirect } from "@sveltejs/kit";
import { destinationRole } from "@/lib/server/session";
import type { PageServerLoad } from "./$types";

/**
 * FR-054 — retour après vérification d'un lien de connexion.
 *
 * Better Auth a déjà posé le cookie de session ; on renvoie simplement le
 * compte vers l'espace correspondant à son rôle.
 */
export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.session) {
    redirect(303, "/login?erreur=session");
  }
  redirect(303, destinationRole(locals.session.user.role));
};
