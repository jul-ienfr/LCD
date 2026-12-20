import { LANGUES, type Langue } from "./i18n";
import {
  LANGUES_PUBLIQUES,
  type LanguePublique,
} from "@/domain/page-publique";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";

export type { Langue } from "./i18n";
export type { LanguePublique } from "@/domain/page-publique";
export { LANGUES_PUBLIQUES } from "@/domain/page-publique";

/**
 * Textes publics communs (en-tete, skip-link, notifications de la racine).
 * La source de verite est la section `commun` des catalogues invite
 * (`src/lib/i18n/catalogues/invite/<locale>.ts`), couverte sur les 18
 * locales du registre : ce module ne garde que la facade historique
 * utilisee par l'en-tete public et les tests.
 */
/**
 * Forme elargie de la section `commun` : les valeurs resolues cote serveur
 * sont des `string`, jamais les litteraux du catalogue francais.
 */
type Elargir<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly Elargir<U>[]
    : T extends object
      ? { -readonly [K in keyof T]: Elargir<T[K]> }
      : T;

export type TraductionsPubliques = Elargir<
  (typeof import("@/lib/i18n/catalogues/invite/fr").fr)["commun"]
>;

/**
 * Langue servie par une surface publique : les locales publiees du registre
 * (spec 010). Un code inconnu est refuse ici, et `traductionsPubliques`
 * replie alors sur le francais.
 */
export const estLangue = (
  valeur: string | null | undefined,
): valeur is LanguePublique =>
  typeof valeur === "string" &&
  (LANGUES_PUBLIQUES as readonly string[]).includes(valeur);

/** Vrai si le code est une langue staff (espace hote, prestataire). */
export const estLangueStaff = (
  valeur: string | null | undefined,
): valeur is Langue =>
  typeof valeur === "string" && (LANGUES as readonly string[]).includes(valeur);

export const traductionsPubliques = (
  langue: string | null | undefined,
) => catalogueInvite(langue).commun;
