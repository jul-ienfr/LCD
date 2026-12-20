import { error } from "@sveltejs/kit";
import { DrizzlePartagesRapportsRepository } from "@/infrastructure/db/repositories/partages-rapports-repository";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { langueRequetePublique } from "@/lib/server/langue";
import { chargerRapportStatistiques } from "@/lib/server/rapport-statistiques";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const { params } = event;
  const langue = langueRequetePublique(event);
  const t = catalogueInvite(langue).partage;
  const partage = await new DrizzlePartagesRapportsRepository().trouverParToken(
    params.token,
  );
  if (!partage) error(404, t.introuvable);

  const rapport = await chargerRapportStatistiques({
    tenantId: partage.tenantId,
    periode: {
      debut: partage.debut,
      finIncluse: partage.fin,
      finExclue: (() => {
        const date = new Date(`${partage.fin}T00:00:00Z`);
        date.setUTCDate(date.getUTCDate() + 1);
        return date.toISOString().slice(0, 10);
      })(),
      libelle: `${partage.debut} → ${partage.fin}`,
    },
    zoneId: partage.zoneId ?? undefined,
  });

  return {
    rapport,
    expireLe: partage.expireLe.toISOString(),
    t,
  };
};
