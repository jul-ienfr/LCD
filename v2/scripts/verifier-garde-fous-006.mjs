// Vérification jetable des garde-fous SQL 0117 à 0119 (FR-049, FR-051, FR-053).
// Ce script crée une base locale éphémère, applique toutes les migrations,
// puis vérifie le comportement réel des triggers et contraintes.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const attendues = JSON.parse(
  readFileSync(join("drizzle", "meta", "_journal.json"), "utf8"),
).entries.length;

const adminUrl = process.env.MIGRATION_DATABASE_URL;
if (!adminUrl) throw new Error("MIGRATION_DATABASE_URL requis");
const parsed = new URL(adminUrl);
if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
  throw new Error("Base locale uniquement");
}

const scratch = `lcd_verif_006_${Date.now()}`;
const options = { max: 1, prepare: false, ssl: false, onnotice: () => {} };
const admin = postgres(adminUrl, options);
let sql;

const resultats = [];
function ok(nom) {
  resultats.push(`OK   ${nom}`);
}
function echec(nom, detail) {
  resultats.push(`ECHEC ${nom} — ${detail}`);
}

async function attendreErreur(nom, requete, codeAttendu = "23514") {
  try {
    await requete();
    echec(nom, "aucune erreur levée");
  } catch (error) {
    if (error.code === codeAttendu) ok(nom);
    else echec(nom, `code ${error.code ?? "?"} au lieu de ${codeAttendu} : ${error.message}`);
  }
}

try {
  await admin.unsafe(`create database "${scratch}"`);
  const url = new URL(adminUrl);
  url.pathname = `/${scratch}`;
  const cli = join(process.cwd(), "node_modules", "drizzle-kit", "bin.cjs");
  const migration = spawnSync(process.execPath, [cli, "migrate"], {
    env: { ...process.env, MIGRATION_DATABASE_URL: url.toString() },
    encoding: "utf8",
    timeout: 180_000,
  });
  if (migration.status !== 0) {
    throw new Error(`migrations: ${(migration.stderr || migration.stdout).trim()}`);
  }
  const s = postgres(url.toString(), options);
  const [compte] = await s`select count(*)::int as n from drizzle.__drizzle_migrations`;
  await s.end({ timeout: 5 });
  if (compte?.n === attendues) ok(`${attendues} migrations appliquées`);
  else echec("migrations", `${compte?.n}/${attendues}`);

  sql = postgres(url.toString(), options);

  const [tenantA] = await sql`insert into tenants (slug, nom) values ('verif-a', 'Verif A') returning id`;
  const [tenantB] = await sql`insert into tenants (slug, nom) values ('verif-b', 'Verif B') returning id`;
  const [zoneA] = await sql`insert into zones_operationnelles (tenant_id, nom) values (${tenantA.id}, 'Zone A') returning id`;
  const [zoneB] = await sql`insert into zones_operationnelles (tenant_id, nom) values (${tenantB.id}, 'Zone B') returning id`;
  await sql`insert into users (id, tenant_id, name, email, role) values ('presta-a', ${tenantA.id}, 'Presta A', 'a@verif.local', 'presta')`;
  await sql`insert into users (id, tenant_id, name, email, role) values ('presta-b', ${tenantB.id}, 'Presta B', 'b@verif.local', 'presta')`;
  await sql`insert into users (id, tenant_id, name, email, role) values ('hote-a', ${tenantA.id}, 'Hote A', 'h@verif.local', 'hote')`;
  ok("jeu de données inter-tenant créé");

  await sql`insert into prestataire_zones (tenant_id, prestataire_id, zone_id) values (${tenantA.id}, 'presta-a', ${zoneA.id})`;
  ok("rattachement même tenant accepté");

  await attendreErreur("zone d'un autre tenant refusée", () =>
    sql`insert into prestataire_zones (tenant_id, prestataire_id, zone_id) values (${tenantA.id}, 'presta-a', ${zoneB.id})`,
  );

  await attendreErreur("prestataire d'un autre tenant refusé", () =>
    sql`insert into prestataire_zones (tenant_id, prestataire_id, zone_id) values (${tenantA.id}, 'presta-b', ${zoneA.id})`,
  );

  await attendreErreur("rôle non presta refusé", () =>
    sql`insert into prestataire_zones (tenant_id, prestataire_id, zone_id) values (${tenantA.id}, 'hote-a', ${zoneA.id})`,
  );

  await attendreErreur("spécialité inconnue refusée", () =>
    sql`update users set specialites = array['menage','inconnue'] where id = 'presta-a'`,
  );

  await attendreErreur("tarif négatif refusé", () =>
    sql`update users set tarif_horaire_centimes = -1 where id = 'presta-a'`,
  );

  await sql`update users set specialites = array['menage','maintenance'], tarif_horaire_centimes = 2500 where id = 'presta-a'`;
  ok("profil prestataire valide accepté");

  await sql`insert into logements (tenant_id, code, nom, zone_id) values (${tenantA.id}, 'L-A', 'Logement A', ${zoneA.id})`;
  ok("logement avec zone du même tenant accepté");

  await sql`insert into logements (tenant_id, code, nom) values (${tenantA.id}, 'L-N', 'Logement sans zone')`;
  ok("logement sans zone accepté");

  await attendreErreur("logement avec zone d'un autre tenant refusé", () =>
    sql`insert into logements (tenant_id, code, nom, zone_id) values (${tenantA.id}, 'L-B', 'Logement B', ${zoneB.id})`,
  );

  const [def] = await sql`
    select p.prosecdef as "securityDefiner", p.proconfig as config
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'verifier_prestataire_zone_meme_tenant'
  `;
  if (def?.securityDefiner && (def.config ?? []).some((c) => c.startsWith("search_path="))) {
    ok("fonction de contrôle SECURITY DEFINER avec search_path figé");
  } else {
    echec("fonction de contrôle", JSON.stringify(def));
  }

  const [rls] = await sql`
    select relrowsecurity as actif from pg_class where oid = 'public.prestataire_zones'::regclass
  `;
  if (rls?.actif) ok("RLS active sur prestataire_zones");
  else echec("RLS prestataire_zones", "désactivée");

  // RLS réelle avec le rôle applicatif et app.tenant_id.
  await sql`grant select, insert, update, delete on prestataire_zones to lcd_app`;
  const [vu] = await sql.begin(async (tx) => {
    await tx`set local role lcd_app`;
    await tx`select set_config('app.tenant_id', ${tenantA.id}, true)`;
    return tx`select count(*)::int as n from prestataire_zones`;
  });
  if (vu?.n === 1) ok("RLS : le rôle applicatif ne voit que son tenant");
  else echec("RLS applicative", `lignes vues = ${vu?.n}`);

  const [rgpd] = await sql`
    select
      (select count(*)::int from information_schema.columns
        where table_schema = 'public' and table_name = 'depenses'
          and column_name = 'justificatif_rgpd_dernier_echec_le') as "colDepense",
      (select count(*)::int from information_schema.columns
        where table_schema = 'public' and table_name = 'missions'
          and column_name in ('preuve_rgpd_purgee_le', 'preuve_refus_historique')) as "colMission",
      (select count(*)::int from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'duree_retention_rgpd') as "fnRetention"
  `;
  if (rgpd?.colDepense === 1 && rgpd?.colMission === 2 && rgpd?.fnRetention === 1) {
    ok("0117 : colonnes de minimisation et fonction de rétention présentes");
  } else {
    echec("0117 RGPD", JSON.stringify(rgpd));
  }

  console.log(resultats.join("\n"));
  const echecs = resultats.filter((r) => r.startsWith("ECHEC")).length;
  if (echecs > 0) process.exitCode = 1;
  else console.log("VERIFICATION 006 : tous les garde-fous SQL sont effectifs.");
} finally {
  if (sql) await sql.end({ timeout: 5 });
  try {
    await admin.unsafe(`drop database if exists "${scratch}" with (force)`);
  } catch {}
  await admin.end({ timeout: 5 });
}
