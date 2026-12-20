import type {
  NatureEntite,
  RegimeEntite,
  TvaEntite,
} from "@/domain/entite";
import { mediateurDepuisEnv } from "@/domain/mediation";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { env } from "@/lib/env";
import { formaterDate } from "@/lib/i18n/formater";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { langueRequetePublique } from "@/lib/server/langue";
import type { PageServerLoad } from "./$types";

/** Libellés locaux des formes d'entité (catalogue `legales`, codes du domaine). */
const CLES_NATURE: Record<NatureEntite, string> = {
  nom_propre: "nature_nom_propre",
  sci_IS: "nature_sci_IS",
  sci_IR: "nature_sci_IR",
  sasu: "nature_sasu",
  eurl: "nature_eurl",
  sarl: "nature_sarl",
  sa: "nature_sa",
  snc: "nature_snc",
  association: "nature_association",
};

const CLES_REGIME: Record<RegimeEntite, string> = {
  micro_bic_non_classe: "regime_micro_bic_non_classe",
  micro_bic_classe: "regime_micro_bic_classe",
  micro_bnc: "regime_micro_bnc",
  reel_simplifie: "regime_reel_simplifie",
  is_2065: "regime_is_2065",
  is_2066: "regime_is_2066",
};

const CLES_TVA: Record<TvaEntite, string> = {
  non: "tva_non",
  franchise: "tva_franchise",
  reelle: "tva_reelle",
};

export const load: PageServerLoad = async (event) => {
  const { url, parent } = event;
  const { apparence } = await parent();
  const langue = langueRequetePublique(event);
  const t = catalogueInvite(langue).legales;
  const slug = url.searchParams.get("tenant")?.trim() || "lcd";
  const tenant = await new DrizzleTenantRepository().trouverParSlug(slug);
  const editeur = tenant && tenant.statut === "actif" ? tenant : null;

  const libelleEntite = (
    table: Record<string, string>,
    valeur: string | null | undefined,
  ): string => (valeur ? tf(table[valeur] ?? valeur, {}) : "—");

  return {
    langue,
    t,
    identite: apparence.identite,
    mediateur: mediateurDepuisEnv({
      nom: env.MEDIATEUR_NOM,
      url: env.MEDIATEUR_URL,
      adresse: env.MEDIATEUR_ADRESSE,
    }),
    editeur: editeur
      ? {
          nom: editeur.nom,
          natureLibelle: libelleEntite(CLES_NATURE, editeur.nature),
          regimeLibelle: libelleEntite(CLES_REGIME, editeur.regime),
          tvaLibelle: libelleEntite(CLES_TVA, editeur.tva),
          siren: editeur.siren ?? null,
          adresse: editeur.adresse ?? null,
          mentionsLegales: editeur.mentionsLegales ?? null,
        }
      : null,
    dateVersion: formaterDate(new Date(), langue, "long"),
  };
};
