/**
 * Port Home Assistant orienté sites — bascule direct / agent local.
 *
 * Un site appairé (`lcd_sites.agent_token_hash`) signifie que la box HA vit
 * dans l'appartement et que LCD est hébergé dehors : les lectures et les
 * commandes passent alors par la file de l'agent local. Un site sans agent
 * garde le chemin direct historique (`BOX_RUNTIME_CONFIG`), indispensable en
 * développement et quand LCD tourne dans l'appartement.
 *
 * Le port est créé pour une requête : la liste des sites est lue une fois,
 * puis réutilisée pour la lecture d'état, la commande et la vérification
 * d'effet — trois appels qui doivent voir la même topologie.
 */
import { randomUUID } from "node:crypto";
import type { PortHa } from "@/application/services/commander-ha";
import type { CommandesLocalesRepository } from "@/application/ports/commandes-locales";
import {
  lireResultatHaLire,
  type PayloadHaCommander,
  type PayloadHaLire,
} from "@/domain/agent-local";
import type { Site } from "@/domain/portes/porte";
import { DrizzleCommandesLocalesRepository } from "@/infrastructure/db/repositories/commandes-locales-repository";
import { DrizzlePortesRepository } from "@/infrastructure/db/repositories/portes-repository";
import { creerPortHa } from "@/infrastructure/adapters/ha-box";
import { env } from "@/lib/env";
import {
  attendreCommande,
  enfilerCommandeHa,
  enfilerLectureHa,
  siteAvecAgent,
} from "@/lib/server/agent-local";

export interface OptionsPortHaSites {
  tenantId: string;
  logementId?: string | null;
  acteur: string;
  /** Port direct historique ; défaut : `BOX_RUNTIME_CONFIG`. */
  direct?: PortHa;
  repo?: CommandesLocalesRepository;
  /** Sites préchargés (tests) ; sinon lus une fois par ce port. */
  sites?: readonly Site[];
  timeoutMs?: number;
  intervalleMs?: number;
  attendre?: (ms: number) => Promise<void>;
}

export function creerPortHaSelonSites(options: OptionsPortHaSites): PortHa {
  const repo = options.repo ?? new DrizzleCommandesLocalesRepository();
  const direct = options.direct ?? creerPortHa(env.BOX_RUNTIME_CONFIG);
  let sites: readonly Site[] | null = options.sites ?? null;

  async function chargerSites(): Promise<readonly Site[]> {
    sites ??= await new DrizzlePortesRepository().listerSites(options.tenantId);
    return sites;
  }

  async function siteDuBox(boxId: string): Promise<Site | null> {
    const liste = await chargerSites();
    return liste.find((site) => site.boxId === boxId) ?? null;
  }

  function attendreOptions() {
    return {
      ...(options.timeoutMs !== undefined
        ? { timeoutMs: options.timeoutMs }
        : {}),
      ...(options.intervalleMs !== undefined
        ? { intervalleMs: options.intervalleMs }
        : {}),
      ...(options.attendre ? { attendre: options.attendre } : {}),
      repo,
    };
  }

  async function annulerSiAttente(site: Site, ref: string): Promise<void> {
    try {
      await repo.expirer(site.tenantId, site.id, ref);
    } catch {
      // Best-effort : la validité courte de 60 s empêchera de toute façon
      // l'exécution tardive.
    }
  }

  return {
    async lire(boxId, entites) {
      const site = await siteDuBox(boxId);
      if (!siteAvecAgent(site)) return direct.lire(boxId, entites);

      const payload: PayloadHaLire = { boxId, entites: [...entites] };
      const ref = `ha-lire:${boxId}:${randomUUID()}`;
      await enfilerLectureHa({
        tenantId: site.tenantId,
        siteId: site.id,
        logementId: options.logementId ?? null,
        payload,
        ref,
        acteur: options.acteur,
        repo,
      });
      const commande = await attendreCommande(
        site.tenantId,
        site.id,
        ref,
        attendreOptions(),
      );
      if (commande?.statut === "reussie") {
        const etats = lireResultatHaLire(commande.resultat);
        if (etats) return etats;
      }
      await annulerSiAttente(site, ref);
      throw new Error("Lecture Home Assistant impossible via l'agent local.");
    },

    async commander(input) {
      const site = await siteDuBox(input.boxId);
      if (!siteAvecAgent(site)) {
        await direct.commander(input);
        return;
      }

      const payload: PayloadHaCommander = {
        boxId: input.boxId,
        domaine: input.domaine,
        service: input.service,
        cible: input.cible,
        valeur: input.valeur,
        ...(input.attribut !== undefined ? { attribut: input.attribut } : {}),
        confirme: input.confirme === true,
      };
      const ref = `ha-commander:${input.boxId}:${randomUUID()}`;
      await enfilerCommandeHa({
        tenantId: site.tenantId,
        siteId: site.id,
        logementId: options.logementId ?? null,
        payload,
        ref,
        acteur: options.acteur,
        repo,
      });
      const commande = await attendreCommande(
        site.tenantId,
        site.id,
        ref,
        attendreOptions(),
      );
      if (commande?.statut === "reussie") return;
      await annulerSiAttente(site, ref);
      throw new Error(
        commande?.statut === "echec"
          ? commande.erreur || "Commande Home Assistant refusée."
          : "Commande Home Assistant impossible via l'agent local.",
      );
    },
  };
}
