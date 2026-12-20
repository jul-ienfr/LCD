import { domaineImportable } from "@/domain/import-annonce";
import type { LecteurAnnonce } from "@/application/ports/import-annonce-repository";

const TAILLE_MAX = 1_500_000;

/**
 * Lit une page publique pour en extraire le texte d'une annonce.
 *
 * Garde-fous : http(s) uniquement, domaine autorisé avant et après
 * redirection, délai court, taille plafonnée, aucun cookie ni authentification.
 * Un site qui rend son contenu en JavaScript renverra peu de texte : le cas
 * d'usage demandera alors un copier-coller.
 */
export function creerLecteurAnnonceFetch(): LecteurAnnonce {
  return {
    async lire(url: string): Promise<string | null> {
      if (!domaineImportable(url)) return null;
      try {
        const reponse = await fetch(url, {
          redirect: "follow",
          signal: AbortSignal.timeout(8_000),
          headers: {
            accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
            "user-agent": "LCD-Import/1.0 (+https://lcd.example; import d'annonce)",
          },
        });
        if (!reponse.ok) return null;
        if (!domaineImportable(reponse.url || url)) return null;
        const type = reponse.headers.get("content-type") ?? "";
        if (!/text\/html|text\/plain|xhtml/i.test(type)) return null;
        const texte = await reponse.text();
        return texte.slice(0, TAILLE_MAX);
      } catch {
        return null;
      }
    },
  };
}
