/**
 * Volume des catalogues français pour le budget de relecture (spec 010, T007).
 *
 * Compte, par surface, les chaînes (hors booléens de configuration), les mots
 * (découpe sur les espaces) et les caractères du catalogue `fr`, ainsi que la
 * ventilation par section de premier niveau. Sert de base au chiffrage de la
 * relecture (native ou prestataire) ; aucun taux ni budget n'est fixé ici.
 *
 * Usage :
 *   npm run i18n:mots
 *   npm run i18n:mots -- --json
 */
import { LOCALES } from "@/domain/langue";
import { fr as inviteFr } from "@/lib/i18n/catalogues/invite/fr";
import { fr as staffFr } from "@/lib/i18n/catalogues/staff/fr";

type Json = string | boolean | Json[] | { [cle: string]: Json };
type Feuille = [cle: string, valeur: string];

function feuilles(valeur: Json, prefixe = "", sortie: Feuille[] = []): Feuille[] {
  if (typeof valeur === "string") {
    sortie.push([prefixe, valeur]);
  } else if (Array.isArray(valeur)) {
    valeur.forEach((entree, index) => feuilles(entree, `${prefixe}[${index}]`, sortie));
  } else if (valeur && typeof valeur === "object") {
    for (const [cle, entree] of Object.entries(valeur)) {
      feuilles(entree, prefixe ? `${prefixe}.${cle}` : cle, sortie);
    }
  }
  return sortie;
}

interface Section {
  readonly section: string;
  readonly cles: number;
  readonly mots: number;
}

interface Volume {
  readonly cles: number;
  readonly mots: number;
  readonly caracteres: number;
  readonly sections: readonly Section[];
}

function compter(liste: readonly Feuille[]): Volume {
  let mots = 0;
  let caracteres = 0;
  const parSection = new Map<string, { cles: number; mots: number }>();
  for (const [cle, valeur] of liste) {
    const nbMots = valeur.trim() ? valeur.trim().split(/\s+/).length : 0;
    mots += nbMots;
    caracteres += valeur.length;
    const section = cle.split(".")[0] ?? cle;
    const courant = parSection.get(section) ?? { cles: 0, mots: 0 };
    courant.cles += 1;
    courant.mots += nbMots;
    parSection.set(section, courant);
  }
  return {
    cles: liste.length,
    mots,
    caracteres,
    sections: [...parSection.entries()]
      .map(([section, valeurs]) => ({ section, ...valeurs }))
      .sort((a, b) => b.mots - a.mots || a.section.localeCompare(b.section)),
  };
}

const invite = compter(feuilles(inviteFr as Json));
const staff = compter(feuilles(staffFr as Json));
const autresLocales = LOCALES.filter((locale) => locale.code !== "fr").length;
const total = {
  cles: invite.cles + staff.cles,
  mots: invite.mots + staff.mots,
  caracteres: invite.caracteres + staff.caracteres,
};
const volume = {
  localeSource: "fr",
  autresLocales,
  invite,
  staff,
  total,
  toutesLocalesHorsFr: {
    cles: total.cles * autresLocales,
    mots: total.mots * autresLocales,
    caracteres: total.caracteres * autresLocales,
  },
};

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(volume, null, 2));
} else {
  const nombre = (valeur: number) => valeur.toLocaleString("fr-FR");
  console.log(`Volume des catalogues fr (source) - ${autresLocales} autres locales`);
  console.log(
    `Invité : ${nombre(invite.cles)} clés, ${nombre(invite.mots)} mots, ${nombre(invite.caracteres)} caractères, ${invite.sections.length} sections`,
  );
  console.log(
    `Staff  : ${nombre(staff.cles)} clés, ${nombre(staff.mots)} mots, ${nombre(staff.caracteres)} caractères, ${staff.sections.length} sections`,
  );
  console.log(
    `Total  : ${nombre(total.cles)} clés, ${nombre(total.mots)} mots, ${nombre(total.caracteres)} caractères par locale`,
  );
  console.log(
    `× ${autresLocales} locales : ${nombre(volume.toutesLocalesHorsFr.cles)} clés-locales, ${nombre(volume.toutesLocalesHorsFr.mots)} mots, ${nombre(volume.toutesLocalesHorsFr.caracteres)} caractères`,
  );
  console.log("");
  console.log("Plus grosses sections invité (mots) :");
  for (const section of invite.sections.slice(0, 10)) {
    console.log(`  ${section.section} : ${nombre(section.mots)} mots (${nombre(section.cles)} clés)`);
  }
  console.log("Plus grosses sections staff (mots) :");
  for (const section of staff.sections.slice(0, 15)) {
    console.log(`  ${section.section} : ${nombre(section.mots)} mots (${nombre(section.cles)} clés)`);
  }
}
