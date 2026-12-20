/**
 * T202 — page publique de conformité.
 *
 * Elle ne publie que les obligations dont la source datée reste valide
 * (FR-086). Le filtre vit dans le domaine, pas dans l'écran : une source
 * absente ou échue disparaît de la page sans exception.
 */
import {
  OBLIGATIONS_CONFORMITE,
  obligationsAffichables,
} from "@/domain/conformite-publique";
import { jourParis } from "@/lib/date-paris";
import { langueRequetePublique } from "@/lib/server/langue";
import { traductionsConformitePublique } from "@/lib/i18n/public/conformite-publique";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const aujourdhui = jourParis();
  const langue = langueRequetePublique(event);
  const t = traductionsConformitePublique(langue);
  const obligations = obligationsAffichables(
    OBLIGATIONS_CONFORMITE,
    aujourdhui,
  ).map((obligation) => {
    const local = t.obligations[obligation.code] ?? {
      titre: obligation.titre,
      resume: obligation.resume,
      portee: obligation.portee,
    };
    return {
      ...obligation,
      titre: local.titre,
      resume: local.resume,
      portee: local.portee,
    };
  });
  return {
    t,
    langue,
    aujourdhui,
    obligations,
  };
};
