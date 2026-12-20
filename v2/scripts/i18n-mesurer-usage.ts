/**
 * Mesure d'usage des langues — spec 010 (T002, T003, T110).
 *
 * Agrège uniquement des compteurs anonymes :
 *   - base : langue des réservations (30 j), préférence des comptes staff,
 *     nationalités des fiches de police (24 mois, seuil d'anonymat) ;
 *   - journaux HTTP (optionnel) : `?lang=`, cookie `lcd_langue`,
 *     `Accept-Language`, lus depuis des lignes JSON Caddy ou combinées.
 * Aucune adresse IP, aucun e-mail, aucun identifiant visiteur n'est écrit.
 *
 * Usage :
 *   npm run i18n:mesurer
 *   npm run i18n:mesurer -- --jours 30 --mois 24 --journal chemin/vers/acces.jsonl
 *   npm run i18n:mesurer -- --sans-base --journal journal.log --sortie .artifacts/i18n-usage
 *
 * Variables : MIGRATION_DATABASE_URL ou DATABASE_URL (rôle autorisé à lire
 * tous les espaces ; sans cela la RLS limite les compteurs à un seul espace).
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import postgres from "postgres";
import { estCodeLocale, langueInfo, type CodeLocale } from "@/domain/langue";
import {
  CODE_AUTRES,
  LOCALES_VAGUE4,
  NATIONALITE_INCONNUE,
  SEUIL_ANONYMAT_DEFAUT,
  SEUIL_VAGUE4_POURCENT,
  agregerDistribution,
  agregerJournal,
  distributionNationalites,
  evaluerPorteVague4,
  partNationalitesVague4,
  partsParLocale,
  type IndicateursVague4,
  type ResultatAgregation,
  type ResultatJournal,
} from "@/lib/i18n/mesure-usage";

interface Options {
  jours: number;
  mois: number;
  seuil: number;
  sortie: string;
  etiquette: string;
  journaux: string[];
  sansBase: boolean;
}

const AIDE = `Mesure d'usage des langues (spec 010, T002/T003/T110)

Options :
  --jours <n>        fenêtre des réservations et des journaux (défaut 30)
  --mois <n>         fenêtre des fiches de police (défaut 24)
  --seuil <n>        seuil d'anonymat des nationalités (défaut ${SEUIL_ANONYMAT_DEFAUT})
  --journal <chemin> fichier ou dossier de journal d'accès (répétable)
  --sortie <dossier> dossier de sortie (défaut .artifacts/i18n-usage)
  --etiquette <txt>  suffixe des fichiers de sortie (défaut date du jour)
  --sans-base        n'interroge pas la base de données
  --aide             affiche cette aide`;

function entierPositif(brut: string | undefined, option: string): number {
  const valeur = Number(brut);
  if (!Number.isInteger(valeur) || valeur <= 0) {
    throw new Error(`${option} attend un entier strictement positif (reçu : ${brut ?? "rien"}).`);
  }
  return valeur;
}

function lireOptions(argv: readonly string[]): Options {
  const aujourdHui = new Date().toISOString().slice(0, 10);
  const options: Options = {
    jours: 30,
    mois: 24,
    seuil: SEUIL_ANONYMAT_DEFAUT,
    sortie: join(".artifacts", "i18n-usage"),
    etiquette: aujourdHui,
    journaux: [],
    sansBase: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const argument = argv[i] ?? "";
    if (argument === "--aide" || argument === "-h") {
      console.log(AIDE);
      process.exit(0);
    } else if (argument === "--sans-base") {
      options.sansBase = true;
    } else if (argument === "--jours") {
      options.jours = entierPositif(argv[++i], "--jours");
    } else if (argument === "--mois") {
      options.mois = entierPositif(argv[++i], "--mois");
    } else if (argument === "--seuil") {
      options.seuil = entierPositif(argv[++i], "--seuil");
    } else if (argument === "--sortie") {
      const valeur = argv[++i];
      if (!valeur) throw new Error("--sortie attend un chemin.");
      options.sortie = valeur;
    } else if (argument === "--etiquette") {
      const valeur = argv[++i];
      if (!valeur) throw new Error("--etiquette attend une valeur.");
      options.etiquette = valeur.replace(/[^a-zA-Z0-9._-]/g, "_");
    } else if (argument === "--journal") {
      const valeur = argv[++i];
      if (!valeur) throw new Error("--journal attend un chemin.");
      options.journaux.push(valeur);
    } else {
      throw new Error(`Option inconnue : ${argument} (voir --aide).`);
    }
  }
  return options;
}

interface LigneSql {
  langue?: string;
  nationalite?: string;
  nb?: number;
  fiches?: number;
  sejours?: number;
}

interface ResultatBase {
  readonly disponible: boolean;
  readonly erreur: string | null;
  readonly reservations: ResultatAgregation;
  readonly comptes: ResultatAgregation;
  readonly nationalites: ResultatAgregation;
  readonly indicateurs: IndicateursVague4;
}

const DISTRIBUTION_VIDE: ResultatAgregation = { total: 0, lignes: [], masquees: null };

function distributionLangues(lignes: readonly LigneSql[]): ResultatAgregation {
  return agregerDistribution(
    lignes.map((ligne) => ({ code: String(ligne.langue ?? ""), nb: Number(ligne.nb ?? 0) })),
  );
}

async function mesurerBase(options: Options): Promise<ResultatBase> {
  const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    return {
      disponible: false,
      erreur: "MIGRATION_DATABASE_URL et DATABASE_URL sont absents.",
      reservations: DISTRIBUTION_VIDE,
      comptes: DISTRIBUTION_VIDE,
      nationalites: DISTRIBUTION_VIDE,
      indicateurs: {},
    };
  }
  const sql = postgres(url, { max: 1, connect_timeout: 5, idle_timeout: 5 });
  try {
    const reservations = await sql<LigneSql[]>`
      select langue, count(*)::int as nb
      from reservations
      where created_at >= now() - (${options.jours} * interval '1 day')
      group by langue
    `;
    const comptes = await sql<LigneSql[]>`
      select langue, count(*)::int as nb
      from users
      where actif = true
      group by langue
    `;
    const fiches = await sql<LigneSql[]>`
      select nationalite,
             count(*)::int as fiches,
             count(distinct reservation_id)::int as sejours
      from fiches_police
      where created_at >= now() - (${options.mois} * interval '1 month')
      group by nationalite
    `;

    const distributionReservations = distributionLangues(reservations);
    const distributionComptes = distributionLangues(comptes);
    const distributionNat = distributionNationalites(
      fiches.map((ligne) => ({
        code: String(ligne.nationalite ?? ""),
        nb: Number(ligne.fiches ?? 0),
      })),
      options.seuil,
    );
    const parSejours = fiches.map((ligne) => ({
      code: String(ligne.nationalite ?? ""),
      nb: Number(ligne.sejours ?? 0),
    }));
    const nationalites: Record<string, number> = {};
    for (const code of LOCALES_VAGUE4) {
      nationalites[code] = partNationalitesVague4(parSejours, code).part;
    }

    return {
      disponible: true,
      erreur: null,
      reservations: distributionReservations,
      comptes: distributionComptes,
      nationalites: distributionNat,
      indicateurs: {
        reservations: partsParLocale(distributionReservations),
        nationalites,
      },
    };
  } catch (erreur) {
    const code =
      erreur && typeof erreur === "object" && "code" in erreur
        ? String((erreur as { code?: unknown }).code)
        : null;
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    return {
      disponible: false,
      erreur: code ? `${code} : ${message}` : message,
      reservations: DISTRIBUTION_VIDE,
      comptes: DISTRIBUTION_VIDE,
      nationalites: DISTRIBUTION_VIDE,
      indicateurs: {},
    };
  } finally {
    await sql.end({ timeout: 2 });
  }
}

function listerFichiersJournaux(chemins: readonly string[]): string[] {
  const fichiers: string[] = [];
  for (const chemin of chemins) {
    if (!existsSync(chemin)) throw new Error(`Journal introuvable : ${chemin}`);
    if (statSync(chemin).isDirectory()) {
      const trouves = readdirSync(chemin)
        .filter((nom) => /\.(log|jsonl|json)$/i.test(nom))
        .sort()
        .map((nom) => join(chemin, nom));
      fichiers.push(...trouves);
    } else {
      fichiers.push(chemin);
    }
  }
  return fichiers.sort();
}

function formaterPourcent(valeur: number): string {
  return `${String(valeur).replace(".", ",")} %`;
}

function libelleLocale(code: string): string {
  if (code === CODE_AUTRES) return "Autres";
  if (code === NATIONALITE_INCONNUE) return NATIONALITE_INCONNUE;
  if (estCodeLocale(code)) {
    const info = langueInfo(code);
    return `${code} (${info.nom})`;
  }
  return code;
}

function tableauDistribution(
  distribution: ResultatAgregation,
  options: { libelleAutres?: string; libelleCode?: (code: string) => string } = {},
): string {
  if (distribution.total === 0) return "_Aucune donnée sur la période._";
  const libelle = options.libelleCode ?? libelleLocale;
  const lignes = [
    "| Valeur | Nombre | Part |",
    "| --- | ---: | ---: |",
    ...distribution.lignes.map((ligne) => {
      const nom =
        ligne.code === CODE_AUTRES
          ? `${options.libelleAutres ?? "Autres"} (< seuil)`
          : libelle(ligne.code);
      return `| ${nom} | ${ligne.nb} | ${formaterPourcent(ligne.part)} |`;
    }),
    `| **Total** | **${distribution.total}** | **100 %** |`,
  ];
  if (distribution.masquees && distribution.masquees.valeurs > 0) {
    lignes.push(
      "",
      `${distribution.masquees.valeurs} valeur(s) sous le seuil d'anonymat regroupée(s) dans « Autres » (${distribution.masquees.nb} fiches).`,
    );
  }
  return lignes.join("\n");
}

function verdictLisible(verdict: string): string {
  if (verdict === "au_dessus") return "au-dessus du seuil";
  if (verdict === "en_dessous") return "en dessous du seuil";
  return "indéterminé (aucune donnée)";
}

function rendreMarkdown(
  options: Options,
  genereLe: string,
  base: ResultatBase,
  journal: { fichiers: readonly string[]; resultat: ResultatJournal } | null,
): string {
  const verdicts = evaluerPorteVague4({
    ...base.indicateurs,
    ...(journal
      ? {
          cookie: partsParLocale(journal.resultat.cookie),
          acceptLanguage: partsParLocale(journal.resultat.acceptLanguage),
        }
      : {}),
  });
  const lignes: string[] = [
    `# Mesure d'usage des langues - ${options.etiquette}`,
    "",
    `Généré le ${genereLe} par \`npm run i18n:mesurer\`.`,
    "",
    `- Fenêtre réservations : ${options.jours} jours`,
    `- Fenêtre fiches de police : ${options.mois} mois`,
    `- Seuil d'anonymat des nationalités : ${options.seuil} fiches`,
    `- Seuil de la porte vague 4 : ${formaterPourcent(SEUIL_VAGUE4_POURCENT)} des séjours`,
    "- Données : compteurs agrégés uniquement, aucune adresse IP ni donnée nominative.",
    "",
  ];

  lignes.push(
    "## 1. Langue enregistrée sur les réservations",
    "",
    base.disponible
      ? tableauDistribution(base.reservations)
      : `_Base indisponible : ${base.erreur ?? "erreur inconnue"}._`,
    "",
    "## 2. Langue choisie par les comptes staff actifs",
    "",
    base.disponible
      ? tableauDistribution(base.comptes)
      : `_Base indisponible : ${base.erreur ?? "erreur inconnue"}._`,
    "",
    "## 3. Nationalités des fiches de police",
    "",
    base.disponible
      ? tableauDistribution(base.nationalites, {
          libelleAutres: "Autres nationalités",
          libelleCode: (code) => code,
        })
      : `_Base indisponible : ${base.erreur ?? "erreur inconnue"}._`,
    "",
  );

  if (journal) {
    lignes.push(
      `## 4. Journaux HTTP (${options.jours} jours)`,
      "",
      `Fichiers lus : ${journal.fichiers.map((f) => `\`${basename(f)}\``).join(", ") || "aucun"}.`,
      `${journal.resultat.lignesLues} ligne(s) reconnue(s), ${journal.resultat.requetes} requête(s) de page retenue(s), ${journal.resultat.ignorees} ligne(s) ignorée(s).`,
      "",
      "### Paramètre `?lang=`",
      "",
      tableauDistribution(journal.resultat.parametre),
      "",
      "### Cookie `lcd_langue`",
      "",
      tableauDistribution(journal.resultat.cookie),
      "",
      "### En-tête `Accept-Language` (meilleure locale servie)",
      "",
      tableauDistribution(journal.resultat.acceptLanguage),
      "",
    );
  }

  const numeroPorte = journal ? 5 : 4;
  const numeroLimites = numeroPorte + 1;

  lignes.push(`## ${numeroPorte}. Porte de décision de la vague 4`, "");

  if (!base.disponible && !journal) {
    lignes.push(
      "_Aucune source exploitable : base indisponible et aucun journal fourni. Le verdict reste indéterminé._",
      "",
    );
  }

  const partsDe = (source: keyof IndicateursVague4, code: CodeLocale): string => {
    const indicateurs: IndicateursVague4 = {
      ...base.indicateurs,
      ...(journal
        ? {
            cookie: partsParLocale(journal.resultat.cookie),
            acceptLanguage: partsParLocale(journal.resultat.acceptLanguage),
          }
        : {}),
    };
    const valeur = indicateurs[source]?.[code];
    return typeof valeur === "number" && Number.isFinite(valeur)
      ? formaterPourcent(valeur)
      : "—";
  };

  lignes.push(
    "| Locale | Réservations | Nationalités | Cookie | Accept-Language | Part max | Verdict |",
    "| --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ...verdicts.map(
      (verdict) =>
        `| ${verdict.code} (${langueInfo(verdict.code).nom}) | ${partsDe("reservations", verdict.code)} | ${partsDe("nationalites", verdict.code)} | ${partsDe("cookie", verdict.code)} | ${partsDe("acceptLanguage", verdict.code)} | ${verdict.partMax === null ? "—" : formaterPourcent(verdict.partMax)} | ${verdictLisible(verdict.verdict)} |`,
    ),
    "",
    "Règle : une locale de la vague 4 passe la porte si au moins une source de données voyageurs atteint 0,5 % des séjours, ou si un segment cible est documenté. « — » signifie que la source n'a pas été mesurée (aucun journal fourni, ou base indisponible).",
    "",
  );

  if (base.disponible) {
    lignes.push(
      `## ${numeroLimites}. Limites de lecture`,
      "",
      "- `reservations.langue` est renseignée depuis la migration 0146 ; les réservations antérieures retombent sur `fr`.",
      "- Les nationalités reposent sur la saisie libre des fiches de police et sur les fiches non purgées (rétention) ; la part vague 4 est un indicateur, pas une preuve d'identité.",
      "- Le cookie `lcd_langue`, le paramètre `?lang=` et l'en-tête `Accept-Language` ne sont pas persistés en base : sans journaux HTTP fournis, ces trois sources restent non mesurées.",
      "- Les compteurs multi-espaces exigent un rôle de base autorisé à lire tous les espaces (RLS) ; avec un rôle applicatif ordinaire, les totaux sont partiels.",
      "",
    );
  }

  return `${lignes.join("\n")}\n`;
}

async function principal(): Promise<void> {
  const options = lireOptions(process.argv.slice(2));
  const maintenant = Date.now();
  const base: ResultatBase = options.sansBase
    ? {
        disponible: false,
        erreur: "mesure base désactivée (--sans-base).",
        reservations: DISTRIBUTION_VIDE,
        comptes: DISTRIBUTION_VIDE,
        nationalites: DISTRIBUTION_VIDE,
        indicateurs: {},
      }
    : await mesurerBase(options);

  let journal: { fichiers: readonly string[]; resultat: ResultatJournal } | null = null;
  if (options.journaux.length > 0) {
    const fichiers = listerFichiersJournaux(options.journaux);
    const depuis = maintenant - options.jours * 24 * 60 * 60 * 1000;
    const lignes = fichiers.flatMap((fichier) =>
      readFileSync(fichier, "utf8").split(/\r?\n/),
    );
    journal = {
      fichiers,
      resultat: agregerJournal(lignes, { depuis, jusqua: maintenant }),
    };
  }

  const genereLe = new Date(maintenant).toISOString();
  const markdown = rendreMarkdown(options, genereLe, base, journal);
  const verdicts = evaluerPorteVague4({
    ...base.indicateurs,
    ...(journal
      ? {
          cookie: partsParLocale(journal.resultat.cookie),
          acceptLanguage: partsParLocale(journal.resultat.acceptLanguage),
        }
      : {}),
  });
  const resultat = {
    genereLe,
    fenetre: {
      joursReservations: options.jours,
      moisNationalites: options.mois,
      joursJournal: options.jours,
    },
    seuilVague4Pourcent: SEUIL_VAGUE4_POURCENT,
    seuilAnonymat: options.seuil,
    base: {
      disponible: base.disponible,
      erreur: base.erreur,
      reservations: base.reservations,
      comptes: base.comptes,
      nationalites: base.nationalites,
    },
    journal: journal
      ? {
          fichiers: journal.fichiers.map((fichier) => basename(fichier)),
          resultat: journal.resultat,
        }
      : null,
    porteVague4: verdicts,
  };

  mkdirSync(options.sortie, { recursive: true });
  const baseNom = join(options.sortie, `i18n-usage-${options.etiquette}`);
  writeFileSync(`${baseNom}.json`, `${JSON.stringify(resultat, null, 2)}\n`, "utf8");
  writeFileSync(`${baseNom}.md`, markdown, "utf8");

  console.log(
    `Base ${base.disponible ? "ok" : `indisponible (${base.erreur ?? "raison inconnue"})`} : ` +
      `réservations ${base.reservations.total}, comptes ${base.comptes.total}, fiches ${base.nationalites.total}.`,
  );
  if (journal) {
    console.log(
      `Journal : ${journal.resultat.lignesLues} ligne(s), ${journal.resultat.requetes} requête(s) de page retenue(s), ${journal.resultat.ignorees} ignorée(s).`,
    );
  }
  const verdictsConsole: Record<string, string> = {
    au_dessus: "au-dessus du seuil",
    en_dessous: "en dessous du seuil",
    indetermine: "indéterminé",
  };
  console.log(
    `Porte vague 4 : ${verdicts
      .map((verdict) => `${verdict.code} ${verdictsConsole[verdict.verdict] ?? verdict.verdict}`)
      .join(", ")}.`,
  );
  console.log(`Fichiers écrits : ${baseNom}.json, ${baseNom}.md`);

  if (!base.disponible && !options.sansBase) {
    process.exitCode = 1;
  }
}

principal().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : String(erreur));
  process.exitCode = 1;
});
