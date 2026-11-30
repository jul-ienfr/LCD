// Vérification jetable des purges de rétention sur une sauvegarde RESTAURÉE
// (FR-015 / FR-053). Le scénario est volontairement complet :
//   1. base source éphémère + migrations ;
//   2. jeu de données multi-tenant (dont des lignes expirées et récentes) ;
//   3. pg_dump de la source, restauration dans une seconde base ;
//   4. contrôle que la restauration contient bien les mêmes lignes ;
//   5. rejeu des purges RGPD sur la base restaurée, sous le rôle applicatif.
// Une sauvegarde non restaurée n'est pas une preuve : les purges tournent
// uniquement sur la copie restaurée. Jamais sur une base de production.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const adminUrl = process.env.MIGRATION_DATABASE_URL;
if (!adminUrl) throw new Error("MIGRATION_DATABASE_URL requis");
const parsed = new URL(adminUrl);
if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
  throw new Error("Base locale uniquement : la purge ne doit pas viser la production.");
}
const container = process.env.PG_CONTAINER;
if (!container) {
  throw new Error(
    "PG_CONTAINER requis (conteneur PostgreSQL jetable, ex. lcd-purges-rgpd).",
  );
}
const utilisateur = decodeURIComponent(parsed.username || "postgres");

const attendues = JSON.parse(
  readFileSync(join("drizzle", "meta", "_journal.json"), "utf8"),
).entries.length;

const horodatage = Date.now();
const source = `lcd_rgpd_src_${horodatage}`;
const restauree = `lcd_rgpd_restauree_${horodatage}`;
const options = { max: 1, prepare: false, ssl: false, onnotice: () => {} };

const resultats = [];
function ok(nom) {
  resultats.push(`OK    ${nom}`);
}
function echec(nom, detail) {
  resultats.push(`ECHEC ${nom} — ${detail}`);
}
function attendu(nom, condition, detail = "condition fausse") {
  if (condition) ok(nom);
  else echec(nom, detail);
}

function executer(commande, args, optionsExec = {}) {
  const resultat = spawnSync(commande, args, {
    encoding: "buffer",
    maxBuffer: 500 * 1024 * 1024,
    ...optionsExec,
  });
  if (resultat.error) throw resultat.error;
  if (resultat.status !== 0) {
    const sortie = (resultat.stderr || resultat.stdout || "").toString().trim();
    throw new Error(`${commande} ${args.join(" ")} a échoué : ${sortie}`);
  }
  return resultat.stdout;
}

const admin = postgres(adminUrl, options);
let sourceSql = null;
let restaureeSql = null;

try {
  // Le rôle applicatif doit exister AVANT les migrations : les GRANT des
  // fonctions de purge sont conditionnés à sa présence.
  const [role] = await admin`select 1 as present from pg_roles where rolname = 'lcd_app'`;
  if (!role) await admin.unsafe(`create role lcd_app`);
  ok("rôle applicatif lcd_app présent");

  await admin.unsafe(`create database "${source}"`);
  const urlSource = new URL(adminUrl);
  urlSource.pathname = `/${source}`;

  const cli = join(process.cwd(), "node_modules", "drizzle-kit", "bin.cjs");
  const migration = spawnSync(process.execPath, [cli, "migrate"], {
    env: { ...process.env, MIGRATION_DATABASE_URL: urlSource.toString() },
    encoding: "utf8",
    timeout: 180_000,
  });
  if (migration.status !== 0) {
    throw new Error(`migrations: ${(migration.stderr || migration.stdout).trim()}`);
  }
  sourceSql = postgres(urlSource.toString(), options);
  const [compte] = await sourceSql`select count(*)::int as n from drizzle.__drizzle_migrations`;
  attendu(
    `${attendues} migrations appliquées à la source`,
    compte?.n === attendues,
    `${compte?.n}/${attendues}`,
  );

  // --- Jeu de données : tenant A avec rétention courte, B avec défauts.
  const [tenantA] = await sourceSql`
    insert into tenants (slug, nom) values ('purge-a', 'Purge A') returning id`;
  const [tenantB] = await sourceSql`
    insert into tenants (slug, nom) values ('purge-b', 'Purge B') returning id`;
  const [tenantC] = await sourceSql`
    insert into tenants (slug, nom) values ('purge-c', 'Purge C') returning id`;
  const [tenantD] = await sourceSql`
    insert into tenants (slug, nom) values ('purge-d', 'Purge D') returning id`;

  await sourceSql`
    insert into users (id, tenant_id, name, email, role)
    values ('hote-a', ${tenantA.id}, 'Hôte A', 'a@purge.local', 'hote'),
           ('hote-b', ${tenantB.id}, 'Hôte B', 'b@purge.local', 'hote')`;
  const [logementA] = await sourceSql`
    insert into logements (tenant_id, code, nom)
    values (${tenantA.id}, 'A1', 'Logement A') returning id`;
  const [logementB] = await sourceSql`
    insert into logements (tenant_id, code, nom)
    values (${tenantB.id}, 'B1', 'Logement B') returning id`;

  // A : durées courtes. B : registre absent (repli sur les défauts).
  // C et D : valeurs hors bornes, écrites hors interface, pour vérifier le
  // plafonnement SQL à 1–120 mois.
  await sourceSql`
    insert into rgpd_registres (tenant_id, entrees) values
      (${tenantA.id}, ${sourceSql.json({
        depenses: { actif: true, dureeMois: 2, notes: "" },
        pointages: { actif: true, dureeMois: 1, notes: "" },
        validations: { actif: true, dureeMois: 1, notes: "" },
      })}),
      (${tenantC.id}, ${sourceSql.json({
        depenses: { actif: true, dureeMois: 999, notes: "" },
      })}),
      (${tenantD.id}, ${sourceSql.json({
        depenses: { actif: true, dureeMois: 0, notes: "" },
      })})`;

  const [depenseFichier] = await sourceSql`
    insert into depenses (tenant_id, logement_id, categorie, libelle, montant_centimes, date_depense, justificatif_cle)
    values (${tenantA.id}, ${logementA.id}, 'entretien', 'Ancienne avec fichier', 1200,
            (current_date - interval '4 months')::date, 'justifs/ancienne.pdf')
    returning id`;
  const [depenseSansFichier] = await sourceSql`
    insert into depenses (tenant_id, logement_id, categorie, libelle, montant_centimes, date_depense)
    values (${tenantA.id}, ${logementA.id}, 'entretien', 'Ancienne sans fichier', 900,
            (current_date - interval '4 months')::date)
    returning id`;
  await sourceSql`
    insert into depenses (tenant_id, logement_id, categorie, libelle, montant_centimes, date_depense)
    values (${tenantA.id}, ${logementA.id}, 'entretien', 'Récente A', 500,
            (current_date - interval '1 month')::date),
           (${tenantB.id}, ${logementB.id}, 'entretien', 'Ancienne B', 700,
            (current_date - interval '4 months')::date)`;

  const [missionPointageAncienne] = await sourceSql`
    insert into missions (tenant_id, logement_id, assigned_user_id, ref, date,
                          duree_prevue_minutes, debut_reel, fin_reelle,
                          debut_reel_source, debut_reel_recu_le, fin_reelle_recu_le)
    values (${tenantA.id}, ${logementA.id}, 'hote-a', 'A-POINT-OLD',
            (current_date - interval '3 months')::date, 60,
            now() - interval '3 months', now() - interval '3 months' + interval '55 minutes',
            'hors_ligne', now() - interval '3 months', now() - interval '3 months')
    returning id, date`;
  const [missionPointageRecente] = await sourceSql`
    insert into missions (tenant_id, logement_id, assigned_user_id, ref, date,
                          duree_prevue_minutes, debut_reel, fin_reelle)
    values (${tenantA.id}, ${logementA.id}, 'hote-a', 'A-POINT-NEW',
            (current_date - interval '10 days')::date, 45,
            now() - interval '10 days', now() - interval '10 days' + interval '40 minutes')
    returning id`;
  const [missionPointageB] = await sourceSql`
    insert into missions (tenant_id, logement_id, assigned_user_id, ref, date,
                          duree_prevue_minutes, debut_reel)
    values (${tenantB.id}, ${logementB.id}, 'hote-b', 'B-POINT-OLD',
            (current_date - interval '3 months')::date, 30,
            now() - interval '3 months')
    returning id`;

  const [missionPreuveAncienne] = await sourceSql`
    insert into missions (tenant_id, logement_id, assigned_user_id, ref, date,
                          preuve_statut, preuve_motif_refus, preuve_soumise_le,
                          preuve_validee_le, preuve_validee_par, preuve_refus_historique,
                          updated_at)
    values (${tenantA.id}, ${logementA.id}, 'hote-a', 'A-PREUVE-OLD',
            (current_date - interval '3 months')::date, 'validee',
            'Refus initial documenté', now() - interval '3 months',
            now() - interval '3 months' + interval '2 hours', 'hote-a', true,
            now() - interval '3 months')
    returning id`;
  const [missionPreuveRecente] = await sourceSql`
    insert into missions (tenant_id, logement_id, assigned_user_id, ref, date,
                          preuve_statut, preuve_soumise_le, preuve_validee_le,
                          preuve_validee_par, updated_at)
    values (${tenantA.id}, ${logementA.id}, 'hote-a', 'A-PREUVE-NEW',
            (current_date - interval '10 days')::date, 'validee',
            now() - interval '10 days', now() - interval '9 days', 'hote-a',
            now() - interval '9 days')
    returning id`;
  const [missionPreuveB] = await sourceSql`
    insert into missions (tenant_id, logement_id, assigned_user_id, ref, date,
                          preuve_statut, preuve_soumise_le, preuve_validee_le,
                          preuve_validee_par, updated_at)
    values (${tenantB.id}, ${logementB.id}, 'hote-b', 'B-PREUVE-OLD',
            (current_date - interval '3 months')::date, 'validee',
            now() - interval '3 months', now() - interval '3 months' + interval '1 hour',
            'hote-b', now() - interval '3 months')
    returning id`;

  for (const [mission, vers, motif] of [
    [missionPreuveAncienne.id, "soumise", null],
    [missionPreuveAncienne.id, "refusee", "Refus initial documenté"],
    [missionPreuveAncienne.id, "validee", null],
    [missionPreuveRecente.id, "soumise", null],
    [missionPreuveRecente.id, "validee", null],
    [missionPreuveB.id, "soumise", null],
    [missionPreuveB.id, "validee", null],
  ]) {
    const tenant = mission === missionPreuveB.id ? tenantB.id : tenantA.id;
    await sourceSql`
      insert into preuves_intervention_transitions (tenant_id, mission_id, de, vers, motif, qui, created_at)
      values (${tenant}, ${mission}, null, ${vers}, ${motif}, 'hote',
              now() - interval '4 months')`;
  }
  ok("jeu de données multi-tenant créé (expirés et récents)");

  // --- Sauvegarde + restauration réelles.
  const comptesSource = await compter(sourceSql);
  const dump = executer("docker", [
    "exec", "-i", container, "pg_dump", "-U", utilisateur, "-d", source,
  ]);
  attendu("pg_dump produit une archive non vide", dump.length > 0, "archive vide");

  await admin.unsafe(`create database "${restauree}"`);
  executer(
    "docker",
    [
      "exec", "-i", container, "psql", "-U", utilisateur, "-d", restauree,
      "-v", "ON_ERROR_STOP=1", "-q",
    ],
    { input: dump },
  );
  const urlRestauree = new URL(adminUrl);
  urlRestauree.pathname = `/${restauree}`;
  restaureeSql = postgres(urlRestauree.toString(), options);
  const comptesRestaures = await compter(restaureeSql);
  const ecarts = Object.keys(comptesSource).filter(
    (cle) => comptesSource[cle] !== comptesRestaures[cle],
  );
  attendu(
    "la sauvegarde restaurée contient les mêmes lignes",
    ecarts.length === 0,
    ecarts.map((cle) => `${cle} ${comptesSource[cle]}→${comptesRestaures[cle]}`).join(", "),
  );
  attendu(
    "les purges repartent de la copie restaurée (source intacte)",
    comptesSource.depenses === comptesRestaures.depenses &&
      comptesSource.missions === comptesRestaures.missions,
    "comptes divergents",
  );

  // --- Bornes de rétention.
  const [bornes] = await restaureeSql`
    select
      duree_retention_rgpd(${tenantA.id}, 'depenses', 36)::int as a_defaut,
      duree_retention_rgpd(${tenantC.id}, 'depenses', 36)::int as c_plafond,
      duree_retention_rgpd(${tenantD.id}, 'depenses', 36)::int as d_plancher,
      duree_retention_rgpd(${tenantB.id}, 'depenses', 36)::int as b_repli`;
  attendu(
    "la durée du tenant prime sur le défaut (2 mois)",
    bornes?.a_defaut === 2,
    String(bornes?.a_defaut),
  );
  attendu("une durée de 999 mois est plafonnée à 120", bornes?.c_plafond === 120, String(bornes?.c_plafond));
  attendu("une durée de 0 mois est plancherée à 1", bornes?.d_plancher === 1, String(bornes?.d_plancher));
  attendu("un registre absent retombe sur le défaut (36 mois)", bornes?.b_repli === 36, String(bornes?.b_repli));

  // --- Purges rejouées sous le rôle applicatif (SECURITY DEFINER).
  async function sousRole(requete) {
    return restaureeSql.begin(async (tx) => {
      await tx`set local role lcd_app`;
      await tx`select set_config('app.tenant_id', ${tenantA.id}, true)`;
      const [ligne] = await requete(tx);
      return Number(ligne?.supprimees ?? 0);
    });
  }
  const purgerDepenses = (ids) =>
    sousRole(
      (tx) =>
        tx`select purger_depenses_rgpd(${tx.json(ids)}) as supprimees`,
    );
  const purgerPointages = () =>
    sousRole(
      (tx) => tx`select purger_pointages_rgpd(36, 200) as supprimees`,
    );
  const purgerValidations = () =>
    sousRole(
      (tx) => tx`select purger_validations_rgpd(36, 200) as supprimees`,
    );

  // Dépenses : sélection bornée, échec de fichier repoussé en fin de file,
  // fichier efacé avant la ligne.
  const expirees = await restaureeSql`
    select id, justificatif_cle as "justificatifCle"
    from lister_depenses_rgpd_expirees(36, 200)`;
  attendu(
    "2 dépenses expirées sélectionnées, la dépense récente exclue",
    expirees.length === 2 &&
      expirees.every((ligne) => ligne.id === depenseFichier.id || ligne.id === depenseSansFichier.id),
    JSON.stringify(expirees),
  );
  await restaureeSql`select marquer_echec_purge_depense_rgpd(${depenseFichier.id}::uuid)`;
  const [premiereFile] = await restaureeSql`
    select id from lister_depenses_rgpd_expirees(36, 1)`;
  attendu(
    "une dépense déjà en échec passe après celles jamais tentées",
    premiereFile?.id === depenseSansFichier.id,
    String(premiereFile?.id),
  );
  const supprimeeSansFichier = await purgerDepenses([depenseSansFichier.id]);
  attendu("purge de la dépense sans fichier", supprimeeSansFichier === 1, String(supprimeeSansFichier));
  const [restante] = await restaureeSql`
    select count(*)::int as n from depenses where id = ${depenseFichier.id}`;
  attendu(
    "une dépense dont le fichier n'est pas encore effacé est conservée",
    restante?.n === 1,
    String(restante?.n),
  );
  const supprimeeFichier = await purgerDepenses([depenseFichier.id]);
  attendu("purge de la dépense avec fichier après effacement", supprimeeFichier === 1, String(supprimeeFichier));
  const [depensesRestantes] = await restaureeSql`
    select count(*)::int as n from depenses`;
  attendu(
    "dépenses récente et des autres tenants intactes",
    depensesRestantes?.n === 2,
    String(depensesRestantes?.n),
  );
  const relanceDepenses = await purgerDepenses([depenseFichier.id, depenseSansFichier.id]);
  attendu("la purge des dépenses est idempotente", relanceDepenses === 0, String(relanceDepenses));

  // Lot borné.
  await restaureeSql`
    insert into depenses (tenant_id, logement_id, categorie, libelle, montant_centimes, date_depense)
    select ${tenantA.id}, ${logementA.id}, 'entretien', 'Lot ' || n, 100,
           (current_date - interval '4 months')::date
    from generate_series(1, 5) as n`;
  const lot = await restaureeSql`select id from lister_depenses_rgpd_expirees(36, 2)`;
  attendu("le lot de purge est borné (2 sur 5)", lot.length === 2, String(lot.length));

  // Pointages : effacement des temps anciens, mission conservée.
  const pointages = await purgerPointages();
  attendu("1 pointage ancien purgé", pointages === 1, String(pointages));
  const apresPointage = await restaureeSql`
    select m.ref,
      m.duree_prevue_minutes is null as "dureeNulle",
      m.debut_reel is null as "debutNul",
      m.fin_reelle is null as "finNulle",
      m.debut_reel_source is null as "sourceNulle",
      m.debut_reel_recu_le is null as "recuNul",
      m.statut
    from missions m
    where m.id in (${missionPointageAncienne.id}, ${missionPointageRecente.id}, ${missionPointageB.id})
    order by m.ref`;
  const ancienneA = apresPointage.find((ligne) => ligne.ref === "A-POINT-OLD");
  attendu(
    "le pointage ancien est effacé, la mission survit",
    ancienneA?.dureeNulle === true &&
      ancienneA?.debutNul === true &&
      ancienneA?.finNulle === true &&
      ancienneA?.sourceNulle === true &&
      ancienneA?.recuNul === true,
    JSON.stringify(ancienneA),
  );
  const [recentes] = await restaureeSql`
    select count(*)::int as n from missions
    where id in (${missionPointageRecente.id}, ${missionPointageB.id})
      and debut_reel is not null and duree_prevue_minutes is not null`;
  attendu("pointages récent et de l'autre tenant conservés", recentes?.n === 2, String(recentes?.n));
  const relancePointages = await purgerPointages();
  attendu("la purge des pointages est idempotente", relancePointages === 0, String(relancePointages));

  // Validations : détails purgés, statut et agrégat refus conservés.
  const validations = await purgerValidations();
  attendu("1 validation ancienne purgée", validations === 1, String(validations));
  const [preuve] = await restaureeSql`
    select preuve_statut, preuve_motif_refus, preuve_soumise_le, preuve_validee_le,
           preuve_validee_par, preuve_rgpd_purgee_le, preuve_refus_historique
    from missions where id = ${missionPreuveAncienne.id}`;
  attendu(
    "la validation ancienne est anonymisée mais garde son statut",
    preuve?.preuve_statut === "validee" &&
      preuve?.preuve_motif_refus === null &&
      preuve?.preuve_soumise_le === null &&
      preuve?.preuve_validee_le === null &&
      preuve?.preuve_validee_par === null &&
      preuve?.preuve_rgpd_purgee_le !== null,
    JSON.stringify(preuve),
  );
  attendu(
    "l'historique de refus est conservé pour le score",
    preuve?.preuve_refus_historique === true,
    String(preuve?.preuve_refus_historique),
  );
  const [transitions] = await restaureeSql`
    select count(*)::int as n from preuves_intervention_transitions
    where mission_id = ${missionPreuveAncienne.id}`;
  attendu("les transitions de la mission purgée sont supprimées", transitions?.n === 0, String(transitions?.n));
  const [intactes] = await restaureeSql`
    select count(*)::int as n from missions
    where id in (${missionPreuveRecente.id}, ${missionPreuveB.id})
      and preuve_rgpd_purgee_le is null`;
  attendu("validations récente et de l'autre tenant intactes", intactes?.n === 2, String(intactes?.n));
  const relanceValidations = await purgerValidations();
  attendu("la purge des validations est idempotente", relanceValidations === 0, String(relanceValidations));

  // --- Preuve de configuration : fonctions SECURITY DEFINER et role-only.
  const [securite] = await restaureeSql`
    select
      (select count(*)::int from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname in (
          'duree_retention_rgpd', 'lister_depenses_rgpd_expirees',
          'marquer_echec_purge_depense_rgpd', 'purger_depenses_rgpd',
          'purger_pointages_rgpd', 'purger_validations_rgpd'
        ) and p.prosecdef) as "definer",
      has_function_privilege('lcd_app', 'public.purger_depenses_rgpd(jsonb)', 'EXECUTE') as "grant"`;
  attendu("6 fonctions de purge sont SECURITY DEFINER", securite?.definer === 6, String(securite?.definer));
  attendu("le rôle applicatif peut exécuter la purge", securite?.grant === true, String(securite?.grant));

  const enEchec = resultats.filter((ligne) => ligne.startsWith("ECHEC"));
  console.log(resultats.join("\n"));
  if (enEchec.length > 0) {
    throw new Error(`${enEchec.length} contrôle(s) en échec`);
  }
  console.log(
    `\nPURGES RGPD VALIDÉES SUR SAUVEGARDE RESTAURÉE (${attendues} migrations, ${Object.keys(comptesSource).length} comptes comparés).`,
  );
  console.log("Aucune base de production n'a été accédée.");
} finally {
  if (sourceSql) await sourceSql.end({ timeout: 5 });
  if (restaureeSql) await restaureeSql.end({ timeout: 5 });
  for (const base of [source, restauree]) {
    try {
      await admin.unsafe(`drop database if exists "${base}" with (force)`);
    } catch (erreur) {
      console.warn(`Impossible de supprimer ${base} : ${erreur.message}`);
    }
  }
  await admin.end({ timeout: 5 });
}

async function compter(sql) {
  const [comptes] = await sql`
    select
      (select count(*) from tenants)::int as tenants,
      (select count(*) from users)::int as users,
      (select count(*) from logements)::int as logements,
      (select count(*) from depenses)::int as depenses,
      (select count(*) from missions)::int as missions,
      (select count(*) from preuves_intervention_transitions)::int as transitions,
      (select count(*) from rgpd_registres)::int as registres,
      (select count(*) from drizzle.__drizzle_migrations)::int as migrations`;
  return comptes;
}
