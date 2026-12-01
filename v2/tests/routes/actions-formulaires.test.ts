/**
 * Garde statique des form actions SvelteKit.
 *
 * SvelteKit refuse une route qui mélange une action `default` et des actions
 * nommées : le POST répond alors 500 (`action_default_with_named`). C'est
 * exactement ce qui est arrivé à `/login` quand le lien magique (FR-054) a
 * ajouté `?/magic` à côté de l'action `default` : la connexion par mot de
 * passe était cassée en production, sans qu'aucun test unitaire ne le voie.
 *
 * Ce test vérifie, sur toutes les pages, deux invariants :
 *
 * 1. une page n'a jamais `default` et une autre action à la fois ;
 * 2. chaque `action="?/<nom>"` d'un formulaire désigne une action existante.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROUTES = fileURLToPath(new URL("../../src/routes/", import.meta.url));

function fichiers(dossier: string, nom: string): string[] {
  const trouves: string[] = [];
  for (const entree of readdirSync(dossier)) {
    const chemin = join(dossier, entree);
    if (statSync(chemin).isDirectory()) {
      trouves.push(...fichiers(chemin, nom));
    } else if (entree === nom) {
      trouves.push(chemin);
    }
  }
  return trouves;
}

/** Index du guillemet fermant de la chaîne ouverte en `debut`. */
function finChaine(source: string, debut: number): number {
  const guillemet = source[debut]!;
  let i = debut + 1;
  while (i < source.length) {
    const c = source[i]!;
    if (c === "\\") {
      i += 2;
      continue;
    }
    if (guillemet === "`" && c === "$" && source[i + 1] === "{") {
      i = finAccolade(source, i + 1) + 1;
      continue;
    }
    if (c === guillemet) return i;
    i += 1;
  }
  return source.length - 1;
}

/** Index de l'accolade fermant celle ouverte en `debut`. */
function finAccolade(source: string, debut: number): number {
  let profondeur = 0;
  let i = debut;
  while (i < source.length) {
    const c = source[i]!;
    if (c === '"' || c === "'" || c === "`") {
      i = finChaine(source, i) + 1;
      continue;
    }
    if (c === "{") profondeur += 1;
    else if (c === "}") {
      profondeur -= 1;
      if (profondeur === 0) return i;
    }
    i += 1;
  }
  return source.length - 1;
}

/** Noms des clés de premier niveau d'un objet littéral `export const actions`. */
export function nomsActions(source: string): string[] | null {
  const debut = source.search(/export const actions\s*=\s*\{/u);
  if (debut === -1) return null;
  let profondeur = 0;
  const noms: string[] = [];
  let attenteCle = true;
  // Les commentaires et les chaînes sont sautés : sans cela, « un compte : »
  // dans une JSDoc passerait pour une clé d'action.
  for (let i = source.indexOf("{", debut); i < source.length; i += 1) {
    const c = source[i]!;
    const suivant = source[i + 1];
    if (c === "/" && suivant === "/") {
      const fin = source.indexOf("\n", i);
      i = fin === -1 ? source.length : fin;
      continue;
    }
    if (c === "/" && suivant === "*") {
      const fin = source.indexOf("*/", i + 2);
      i = fin === -1 ? source.length : fin + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      i = finChaine(source, i);
      continue;
    }
    if (c === "{") {
      profondeur += 1;
    } else if (c === "}") {
      profondeur -= 1;
      if (profondeur === 0) break;
    } else if (profondeur === 1 && attenteCle) {
      const m = /^\s*([A-Za-z_$][\w$]*)\s*:/u.exec(source.slice(i));
      if (m) {
        noms.push(m[1]!);
        attenteCle = false;
        i += m[0].length - 1;
      }
    } else if (profondeur === 1 && c === ",") {
      attenteCle = true;
    }
  }
  return noms;
}

/** Cibles `?/<nom>` déclarées par les formulaires de la page. */
export function actionsFormulaires(source: string): string[] {
  return [...source.matchAll(/action="\?\/([A-Za-z_$][\w$]*)"/gu)].map(
    (m) => m[1]!,
  );
}

describe("form actions des pages", () => {
  const serveurs = fichiers(ROUTES, "+page.server.ts");

  it("trouve bien les pages serveur", () => {
    expect(serveurs.length).toBeGreaterThan(50);
  });

  it("aucune page ne mélange l'action default et des actions nommées", () => {
    const fautives: string[] = [];
    for (const fichier of serveurs) {
      const noms = nomsActions(readFileSync(fichier, "utf-8"));
      if (!noms) continue;
      if (noms.includes("default") && noms.length > 1) {
        fautives.push(
          `${relative(ROUTES, fichier)} : ${noms.join(", ")} (une route nommée ne peut pas garder default)`,
        );
      }
    }
    expect(fautives).toEqual([]);
  });

  it("chaque formulaire cible une action existante", () => {
    const fautives: string[] = [];
    for (const fichier of serveurs) {
      const noms = nomsActions(readFileSync(fichier, "utf-8"));
      if (!noms) continue;
      const page = fichier.replace("+page.server.ts", "+page.svelte");
      let sourcePage: string;
      try {
        sourcePage = readFileSync(page, "utf-8");
      } catch {
        continue;
      }
      for (const cible of actionsFormulaires(sourcePage)) {
        if (!noms.includes(cible)) {
          fautives.push(
            `${relative(ROUTES, page)} cible ?/${cible}, absent de ${noms.join(", ") || "(aucune action)"}`,
          );
        }
      }
    }
    expect(fautives).toEqual([]);
  });

  it("la connexion par mot de passe reste joignable sur /login", () => {
    const serveur = readFileSync(join(ROUTES, "login", "+page.server.ts"), "utf-8");
    const page = readFileSync(join(ROUTES, "login", "+page.svelte"), "utf-8");
    const noms = nomsActions(serveur) ?? [];
    // Le lien magique impose des actions nommées : la connexion en est une.
    expect(noms).toContain("connexion");
    expect(noms).toContain("magic");
    expect(noms).not.toContain("default");
    expect(actionsFormulaires(page)).toContain("connexion");
  });
});
