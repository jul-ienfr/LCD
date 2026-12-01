#!/usr/bin/env node
/**
 * Archive des photos pour la sauvegarde hors-site (spec 006, FR-007).
 *
 * `scripts/backup-vps.sh` couvre le volume photos sur le VPS. Le workflow
 * `.github/workflows/v2-backup.yml` tourne, lui, hors du VPS : cette commande
 * produit la même couverture — une archive tar.gz du répertoire de stockage,
 * son empreinte SHA-256 et un manifeste de complétude comptant les fichiers
 * vivants et les entrées réellement archivées. Une archive incomplète sort en
 * code 3 : le workflow échoue et alerte, jamais de copie muette.
 *
 * Usage :
 *   STOCKAGE_LOCAL_DIR=.data/photos node scripts/archiver-photos.mjs
 * Variables : BACKUP_DIR (défaut `backups`).
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { construirePreuve } from "./preuve-photos.mjs";

export const PREFIXE_PHOTOS = "photos-";

/** Horodatage stable et triable : `20261124-031500`. */
export function horodatage(date = new Date()) {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\..+$/, "")
    .replace("T", "-");
}

/** Liste récursive des fichiers d'un répertoire, en chemins relatifs POSIX. */
export function fichiersDe(dossier) {
  if (!existsSync(dossier)) return [];
  const sortie = [];
  const parcourir = (courant) => {
    for (const entree of readdirSync(courant, { withFileTypes: true })) {
      const chemin = join(courant, entree.name);
      if (entree.isDirectory()) {
        parcourir(chemin);
      } else if (entree.isFile()) {
        sortie.push(relative(dossier, chemin).split(sep).join("/"));
      }
    }
  };
  parcourir(dossier);
  return sortie.sort();
}

/** Manifeste de complétude à écrire à côté de l'archive. */
export function manifestePhotos({
  archive,
  sha256,
  fichiersVivants,
  fichiersArchives,
  octets,
  prisLe,
}) {
  return construirePreuve({
    archive,
    sha256,
    fichiers: fichiersVivants,
    fichiersArchive: fichiersArchives,
    octets,
    prisLe,
  });
}

async function principal() {
  const dossierPhotos = process.env.STOCKAGE_LOCAL_DIR?.trim() || ".data/photos";
  const dossierSortie = process.env.BACKUP_DIR?.trim() || "backups";
  const maintenant = new Date();
  const nom = `${PREFIXE_PHOTOS}${horodatage(maintenant)}.tar.gz`;

  mkdirSync(dossierSortie, { recursive: true });
  const chemin = join(dossierSortie, nom);

  const vivants = fichiersDe(dossierPhotos);
  let octets = 0;
  for (const fichier of vivants) {
    octets += statSync(join(dossierPhotos, fichier)).size;
  }

  // `tar` est présent sur les runners GitHub et sur les VPS ; on archive le
  // contenu du répertoire, pas son chemin, pour rester portable.
  if (vivants.length > 0) {
    const resultat = spawnSync(
      "tar",
      ["-czf", chemin, "-C", dossierPhotos, "."],
      { encoding: "utf8" },
    );
    if (resultat.error) throw resultat.error;
    if (resultat.status !== 0) {
      throw new Error(`tar a échoué : ${resultat.stderr?.trim() || "inconnu"}`);
    }
  } else {
    // Répertoire vide ou absent : une archive vide est valide et complète.
    const resultat = spawnSync(
      "tar",
      ["-czf", chemin, "-T", "/dev/null"],
      { encoding: "utf8" },
    );
    if (resultat.error) throw resultat.error;
    if (resultat.status !== 0) {
      throw new Error(`tar a échoué : ${resultat.stderr?.trim() || "inconnu"}`);
    }
  }

  const liste = spawnSync("tar", ["-tzf", chemin], { encoding: "utf8" });
  if (liste.error) throw liste.error;
  if (liste.status !== 0) {
    throw new Error(`tar -t a échoué : ${liste.stderr?.trim() || "inconnu"}`);
  }
  const archives = (liste.stdout ?? "")
    .split("\n")
    .map((ligne) => ligne.trim())
    .filter((ligne) => ligne.length > 0 && !ligne.endsWith("/")).length;

  const sha256 = createHash("sha256").update(readFileSync(chemin)).digest("hex");
  const manifeste = manifestePhotos({
    archive: nom,
    sha256,
    fichiersVivants: vivants.length,
    fichiersArchives: archives,
    octets,
    prisLe: maintenant.toISOString(),
  });
  writeFileSync(`${chemin}.json`, `${JSON.stringify(manifeste, null, 2)}\n`);

  console.log(JSON.stringify(manifeste));
  if (!manifeste.complet) {
    console.error(
      `Archive photos incomplète : ${archives}/${vivants.length} fichiers.`,
    );
    process.exit(3);
  }
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await principal();
}
