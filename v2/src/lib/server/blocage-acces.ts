/**
 * Périmètre d'action d'un acteur sur les blocages (spec 008, T022 quater).
 *
 * Le domaine décide (`domain/ha/blocage.ts`) ; ce module fournit les FAITS :
 * quel profil, sur quels logements. Il est le seul endroit qui traduit une
 * session ou un rôle en périmètre, pour que la route et l'écran ne divergent
 * pas.
 *
 * Le propriétaire n'a pas de périmètre par zone : il possède des logements
 * nommés, via `logement_proprietaires`. On réutilise ce qui existe — créer une
 * seconde source de vérité rendrait un retrait de mandat inopérant.
 */

import type { DemandeurBlocage, ProfilBlocage } from "@/domain/ha/blocage";
import type { SessionApp } from "@/lib/server/session";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleLogementProprietaireRepository } from "@/infrastructure/db/repositories/logement-proprietaire-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { withTenant } from "@/infrastructure/db/client";

export interface ActeurBlocage {
  profil: ProfilBlocage;
  acteur: string;
  toutLeTenant: boolean;
  logementsAutorises: string[];
}

/** Rôle de session → profil de blocage. `operateur` est l'alias de `hote`. */
function profilDeRole(role: string | null | undefined): ProfilBlocage | null {
  const brut = role ?? "";
  if (brut === "super_admin" || brut === "admin") return "admin";
  if (brut === "hote" || brut === "operateur") return "gestionnaire";
  if (brut === "proprietaire") return "proprietaire";
  return null;
}

/**
 * Construit le périmètre d'un acteur.
 *
 * Un gestionnaire bloque dans tout le tenant : il n'existe pas encore de
 * notion de zone par opérateur dans la session. Le jour où elle existera,
 * c'est ici qu'on la lira — pas dans la route.
 */
export async function perimetreBlocage(
  session: SessionApp,
  tenantId: string,
): Promise<ActeurBlocage | null> {
  const profil = profilDeRole(session.user.role);
  if (!profil) return null;

  const acteur = session.user.email ?? session.user.id;
  if (profil === "proprietaire") {
    const possedes = await new DrizzleLogementProprietaireRepository()
      .listerLogements(tenantId, session.user.id)
      .catch(() => []);
    return {
      profil,
      acteur,
      toutLeTenant: false,
      logementsAutorises: possedes.map((logement) => logement.id),
    };
  }

  // Gestionnaire : lire son périmètre réel plutôt que de supposer « tout ».
  if (profil === "gestionnaire") {
    const perimetre = await perimetreDeSession(session, tenantId);
    return {
      profil,
      acteur,
      toutLeTenant: perimetre.toutLeTenant,
      logementsAutorises: perimetre.toutLeTenant
        ? []
        : [...perimetre.niveaux.entries()]
            .filter(([, niveau]) => niveau === "gestion")
            .map(([logementId]) => logementId),
    };
  }

  return {
    profil,
    acteur,
    toutLeTenant: profil === "admin",
    logementsAutorises: [],
  };
}

/** Vue domaine du périmètre, pour `peutPoserBlocage` / `peutRetirerBlocage`. */
export function demandeurDe(acteur: ActeurBlocage): DemandeurBlocage {
  return {
    profil: acteur.profil,
    acteur: acteur.acteur,
    toutLeTenant: acteur.toutLeTenant,
    logementsAutorises: acteur.logementsAutorises,
  };
}

/**
 * Trace le geste. Un blocage change ce que le voyageur voit : il doit être
 * attribuable, pas seulement présent en base.
 */
export async function tracerBlocage(input: {
  tenantId: string;
  acteur: string;
  action: "blocage.poser" | "blocage.retirer";
  blocageId: string;
  logementId: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  await withTenant(input.tenantId, (tx) =>
    tx.insert(auditLogs).values({
      tenantId: input.tenantId,
      qui: input.acteur,
      action: input.action,
      cible: input.blocageId,
      ref: input.logementId,
      payload: input.payload,
    }),
  );
}

/** Réexporté pour les tests : ils vérifient l'existence sans base. */
export function depotBlocages(): DrizzleBlocageRepository {
  return new DrizzleBlocageRepository();
}
