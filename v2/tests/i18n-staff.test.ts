import { describe, expect, it } from "vitest";
import { formaterMessage } from "@/lib/i18n/message";
import {
  LANGUES_STAFF,
  resoudreLangue,
  traductionsAssistant,
  traductionsCompte,
  traductionsConnexion,
  traductionsEspaces,
  traductionsFournisseurs,
  traductionsLectureSeule,
  traductionsSupervision,
  traductionsTache,
  traductionsWhatsapp,
} from "@/lib/i18n-staff";
import { traductionsTableauBord } from "@/lib/i18n-dashboard";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsAudit } from "@/lib/i18n-audit";
import { traductionsLogements } from "@/lib/i18n-logements";

type Chargeur = (langue: string) => Record<string, unknown>;

describe("i18n staff — connexion", () => {
  it("fournit les cinq langues sans repli silencieux", () => {
    for (const langue of LANGUES_STAFF) {
      const t = traductionsConnexion(langue);
      expect(t.seConnecter.length).toBeGreaterThan(1);
      expect(t.erreurAcces.length).toBeGreaterThan(10);
    }
  });

  it("résout la langue du cookie ou de l’URL", () => {
    expect(resoudreLangue("de")).toBe("de");
    expect(resoudreLangue("xx")).toBe("fr");
    expect(resoudreLangue(null)).toBe("fr");
  });

  it("retombe en français pour une langue inconnue", () => {
    expect(traductionsConnexion("xx").bonRetour).toBe("Bon retour.");
  });

  it("traduit les écrans de compte (mot de passe oublié, 2FA) dans les 18 langues", () => {
    for (const langue of LANGUES_STAFF) {
      const t = traductionsCompte(langue);
      expect(t.envoyerLien.length, langue).toBeGreaterThan(1);
      expect(t.deuxFacteursTitre.length, langue).toBeGreaterThan(1);
      if (langue !== "fr") {
        expect(t.motDePasseOublieTitre, langue).not.toBe("Mot de passe oublié");
        expect(t.deuxFacteursTitre, langue).not.toBe("Double authentification");
      }
    }
    expect(traductionsCompte("xx").motDePasseOublieTitre).toBe("Mot de passe oublié");
    expect(traductionsCompte(null).envoyerLien).toBe("Envoyer le lien");
    expect(
      formaterMessage(
        traductionsCompte("fr").motDePasseOublieTitreMeta,
        { nom: "LCD Parc" },
        "fr-FR",
      ),
    ).toBe("Mot de passe oublié — LCD Parc");
  });

  it("traduit la page d'aperçu en lecture seule dans les 18 langues", () => {
    for (const langue of LANGUES_STAFF) {
      const t = traductionsLectureSeule(langue);
      expect(t.texte.length, langue).toBeGreaterThan(10);
      if (langue !== "fr") {
        expect(t.titre, langue).not.toBe("Lecture seule pendant l’aperçu");
      }
    }
    expect(traductionsLectureSeule("xx").titre).toBe("Lecture seule pendant l’aperçu");
  });

  it("traduit le tableau de bord de supervision dans les 18 langues", () => {
    for (const langue of LANGUES_STAFF) {
      const t = traductionsSupervision(langue);
      expect(t.titre.length, langue).toBeGreaterThan(1);
      expect(t.carteExportTexte.length, langue).toBeGreaterThan(10);
      if (langue !== "fr") {
        expect(t.alertesTitre, langue).not.toBe("Alertes d’exploitation");
        expect(t.ownerAbsent, langue).not.toBe(
          "Connexion owner absente : renseignez MIGRATION_DATABASE_URL pour activer la supervision cross-tenant.",
        );
      }
    }
    expect(traductionsSupervision("xx").titre).toBe("Supervision");
    expect(
      formaterMessage(traductionsSupervision("fr").tentatives, { n: 3 }, "fr-FR"),
    ).toBe("3 tentatives");
    expect(
      formaterMessage(traductionsSupervision("fr").tlsExpire, { jours: 1 }, "fr-FR"),
    ).toContain("1 jour");
    expect(
      formaterMessage(traductionsSupervision("pl").tlsExpire, { jours: 3 }, "pl-PL"),
    ).toContain("3");
  });

  /**
   * Placeholders réels d'un message ICU : les littéraux des branches d'un
   * `plural`/`select` (`one {Nuit}`) ne sont pas des placeholders.
   */
  function placeholders(texte: string): string[] {
    const noms: string[] = [];
    const lire = (debut: number, fin: number): void => {
      let index = debut;
      while (index < fin) {
        const ouvert = texte.indexOf("{", index);
        if (ouvert === -1 || ouvert >= fin) break;
        let profondeur = 0;
        let fermant = -1;
        for (let j = ouvert; j < fin; j += 1) {
          if (texte[j] === "{") profondeur += 1;
          else if (texte[j] === "}") {
            profondeur -= 1;
            if (profondeur === 0) {
              fermant = j;
              break;
            }
          }
        }
        if (fermant === -1) break;
        const contenu = texte.slice(ouvert + 1, fermant);
        const select = contenu.match(
          /^\s*([a-zA-Z][a-zA-Z0-9_]*)\s*,\s*(plural|select)\s*,/,
        );
        if (select) {
          noms.push(select[1]!);
          let curseur = ouvert + 1 + select[0].length;
          while (curseur < fermant) {
            const debutBranche = texte.indexOf("{", curseur);
            if (debutBranche === -1 || debutBranche >= fermant) break;
            let p = 0;
            let finBranche = -1;
            for (let j = debutBranche; j < fermant; j += 1) {
              if (texte[j] === "{") p += 1;
              else if (texte[j] === "}") {
                p -= 1;
                if (p === 0) {
                  finBranche = j;
                  break;
                }
              }
            }
            if (finBranche === -1) break;
            lire(debutBranche + 1, finBranche);
            curseur = finBranche + 1;
          }
        } else {
          const simple = contenu.match(/^\s*([a-zA-Z][a-zA-Z0-9_]*)/);
          if (simple) noms.push(simple[1]!);
        }
        index = fermant + 1;
      }
    };
    lire(0, texte.length);
    return [...new Set(noms)].sort();
  }

  it("traduit les sous-pages de supervision dans les 18 langues", () => {
    const chargeurs: Record<string, Chargeur> = {
      espaces: traductionsEspaces as unknown as Chargeur,
      tache: traductionsTache as unknown as Chargeur,
      whatsapp: traductionsWhatsapp as unknown as Chargeur,
      assistant: traductionsAssistant as unknown as Chargeur,
      fournisseurs: traductionsFournisseurs as unknown as Chargeur,
    };
    const temoins: Record<string, string> = {
      espaces: "espaceCree",
      tache: "historique",
      whatsapp: "titre",
      assistant: "titre",
      fournisseurs: "titre",
    };
    for (const [nom, charger] of Object.entries(chargeurs)) {
      const modele = charger("fr");
      expect(modele[temoins[nom]!], nom).toBeTypeOf("string");
      // Un repli de façade masquerait une clé manquante : on vérifie donc que
      // chaque clé du français existe et reste traduite dans chaque langue.
      for (const langue of LANGUES_STAFF) {
        const cible = charger(langue);
        expect(Object.keys(cible).sort(), `${nom}/${langue}`).toEqual(
          Object.keys(modele).sort(),
        );
        for (const [cle, valeur] of Object.entries(cible)) {
          expect(typeof valeur, `${nom}/${langue}/${cle}`).toBe("string");
          expect(
            (valeur as string).length,
            `${nom}/${langue}/${cle}`,
          ).toBeGreaterThan(0);
          expect(
            placeholders(valeur as string),
            `placeholders ${nom}/${langue}/${cle}`,
          ).toEqual(placeholders(modele[cle] as string));
        }
      }
    }
    expect(chargeurs.espaces!("xx").titre).toBe("Créer un espace");
    expect(chargeurs.whatsapp!("xx").titre).toBe("WhatsApp par espace");
  });

  it("traduit le tableau de bord dans les cinq langues", () => {
    for (const langue of LANGUES_STAFF) {
      expect(traductionsTableauBord(langue).logements.length).toBeGreaterThan(1);
      expect(traductionsTableauBord(langue).ca.length).toBeGreaterThan(1);
    }
    expect(traductionsTableauBord("xx").bonjour).toBe("Bonjour");
  });

  it("traduit la navigation staff dans les cinq langues", () => {
    for (const langue of LANGUES_STAFF) {
      expect(traductionsNavigation(langue).exploitation.length).toBeGreaterThan(1);
      expect(traductionsNavigation(langue).quitter.length).toBeGreaterThan(1);
      expect((traductionsNavigation(langue).roles.admin ?? "").length).toBeGreaterThan(1);
    }
    expect(traductionsNavigation("xx").voirSite).toBe("Voir le site");
  });

  it("traduit le journal d’audit", () => {
    for (const langue of LANGUES_STAFF) {
      expect(traductionsAudit(langue).filtrer.length).toBeGreaterThan(0);
      expect(traductionsAudit(langue).purger.length).toBeGreaterThan(0);
    }
    expect(traductionsAudit("xx").tableau).toBe("Tableau de bord");
  });

  it("traduit la page logements", () => {
    for (const langue of LANGUES_STAFF) {
      const t = traductionsLogements(langue);
      expect(t.titre.length).toBeGreaterThan(1);
      expect(formaterMessage(t.cree, { code: "log-1" }, "fr-FR")).toContain("log-1");
    }
    expect(traductionsLogements("xx").titre).toBe("Logements");
  });
});
