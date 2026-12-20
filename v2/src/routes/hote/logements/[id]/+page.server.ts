import { error, fail } from "@sveltejs/kit";
import { randomUUID } from "node:crypto";
import { DefinirEnregistrementLogement } from "@/application/use-cases/definir-enregistrement-logement";
import { ErreurMetier } from "@/domain/erreurs";
import { urlGuidePartenaireValide } from "@/domain/logement";
import { exigerGestionLogement, peutVoirLogement } from "@/domain/perimetre";
import {
  cleValide,
  dureeCleHeures,
  refRotationWifi,
  ssidPrincipalValide,
} from "@/domain/wifi-invite";
import { lireResultatWifiInvite } from "@/domain/agent-local";
import { GererWifiInvite } from "@/application/use-cases/gerer-wifi-invite";
import { aWifiPrincipal } from "@/application/ports/wifi-invite";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleCommandesLocalesRepository } from "@/infrastructure/db/repositories/commandes-locales-repository";
import { DrizzlePortesRepository } from "@/infrastructure/db/repositories/portes-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { creerFabriqueWifiInvite } from "@/infrastructure/adapters/wifi-invite";
import { creerTokenCalendrier } from "@/lib/calendrier-token";
import { jourParis } from "@/lib/date-paris";
import { env } from "@/lib/env";
import { traductionsDetails } from "@/lib/i18n-details";
import { traductionsEtatsDesLieux } from "@/lib/i18n-etats-des-lieux";
import { logErreur } from "@/lib/logger";
import {
  attendreCommande,
  enfilerChangementPrincipal,
  enfilerRotationWifi,
  payloadRotation,
  siteAvecAgent,
} from "@/lib/server/agent-local";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

function texteOuNull(valeur: FormDataEntryValue | null, max: number): string | null {
  const texte = String(valeur ?? "").trim();
  if (!texte) return null;
  return texte.slice(0, max);
}

function baseCalendrier(): string {
  return env.APP_URL.replace(/\/$/u, "");
}

function messageLogementIntrouvable(langue: string): string {
  return traductionsEtatsDesLieux(langue).logementIntrouvable;
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsDetails(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  // Périmètre : la fiche d'un logement hors périmètre répond 404, comme s'il
  // n'existait pas. Aucun écran ne révèle le parc d'un autre gestionnaire.
  if (!peutVoirLogement(await perimetreDeSession(session, tenantId), event.params.id)) {
    error(404, messageLogementIntrouvable(langue));
  }
  const logement = await new DrizzleLogementRepository().trouverParId(
    tenantId,
    event.params.id,
  );
  if (!logement) error(404, messageLogementIntrouvable(langue));

  const token = creerTokenCalendrier({
    tenantId,
    logementId: logement.id,
  });
  const urlCalendrier = `${baseCalendrier()}/hote/logements/${logement.id}/calendrier?t=${encodeURIComponent(token)}`;

  // Agent local : quand un site appairé pilote la box depuis l'appartement,
  // les actions Wi-Fi sont mises en file et exécutées en sortie. L'écran
  // montre l'état du lien et les dernières commandes, sans aucun jeton.
  const portes = new DrizzlePortesRepository();
  const site = logement.siteId
    ? await portes.trouverSite(tenantId, logement.siteId)
    : null;
  const sites = await portes.listerSites(tenantId);
  const commandesAgent = siteAvecAgent(site)
    ? (
        await new DrizzleCommandesLocalesRepository().listerPourLogement(
          tenantId,
          logement.id,
          10,
        )
      )
        // Les lectures d'états HA sont du bruit pour l'écran : on ne montre
        // que les actions (Wi-Fi et commandes HA).
        .filter((commande) => commande.type !== "ha_lire")
        .slice(0, 5)
    : [];

  return {
    t,
    logement: {
      id: logement.id,
      code: logement.code,
      nom: logement.nom,
      checkinHeure: logement.checkinHeure ?? "",
      urgenceTel: logement.urgenceTel ?? "",
      wifiSsid: logement.wifiSsid ?? "",
      wifiPassword: logement.wifiPassword ?? "",
      wifiPrincipalSsid: logement.wifiPrincipalSsid ?? "",
      wifiPrincipalPassword: logement.wifiPrincipalPassword ?? "",
      wifiQrUrl: `/api/wifi/${logement.id}/qr`,
      wifiProfilUrl: `/api/wifi/${logement.id}/profil`,
      checkinInstructions: logement.checkinInstructions ?? "",
      regles: logement.regles ?? "",
      guideTexte: logement.guideTexte ?? "",
      guidePartenaireNom: logement.guidePartenaireNom ?? "",
      guidePartenaireUrl: logement.guidePartenaireUrl ?? "",
      numeroEnregistrement: logement.numeroEnregistrement ?? "",
      enregistrementObligatoire: logement.enregistrementObligatoire ?? false,
    },
    agentLocal: {
      actif: siteAvecAgent(site),
      siteId: site?.id ?? null,
      siteNom: site?.nom ?? null,
      transport: site?.agentTransport ?? null,
      dernierContactLe: site?.agentDernierContactLe ?? null,
      commandes: commandesAgent.map((commande) => ({
        id: commande.id,
        type: commande.type,
        statut: commande.statut,
        creeLe: commande.creeLe,
        erreur: commande.erreur,
      })),
    },
    sites: sites.map((entree) => ({
      id: entree.id,
      code: entree.code,
      nom: entree.nom,
    })),
    /** Date proposée par défaut pour la rotation de clé WiFi (aujourd'hui). */
    departDefaut: jourParis(),
    urlCalendrier,
  };
};

export const actions = {
  guide: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsDetails(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const checkinHeure = texteOuNull(donnees.get("checkinHeure"), 5);

    // Modifier la fiche est une écriture : elle exige le niveau `gestion` sur
    // ce logement précis, pas seulement d'y avoir accès en lecture.
    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );

    if (checkinHeure && !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkinHeure)) {
      return fail(400, {
        ok: false,
        action: "guide",
        message: t.lgCheckinInvalide,
      });
    }

    const logement = await new DrizzleLogementRepository().trouverParId(
      tenantId,
      logementId,
    );
    if (!logement) error(404, messageLogementIntrouvable(langue));

    const guidePartenaireUrl = texteOuNull(
      donnees.get("guidePartenaireUrl"),
      500,
    );
    if (guidePartenaireUrl && !urlGuidePartenaireValide(guidePartenaireUrl)) {
      return fail(400, {
        ok: false,
        action: "guide",
        message: t.lgGuideUrlInvalide,
      });
    }

    try {
      await new DrizzleLogementRepository().mettreAJourGuide(
        tenantId,
        logementId,
        {
          checkinHeure,
          checkinInstructions: texteOuNull(
            donnees.get("checkinInstructions"),
            4000,
          ),
          wifiSsid: texteOuNull(donnees.get("wifiSsid"), 200),
          wifiPassword: texteOuNull(donnees.get("wifiPassword"), 200),
          regles: texteOuNull(donnees.get("regles"), 4000),
          urgenceTel: texteOuNull(donnees.get("urgenceTel"), 40),
          guideTexte: texteOuNull(donnees.get("guideTexte"), 8000),
          guidePartenaireNom: texteOuNull(
            donnees.get("guidePartenaireNom"),
            80,
          ),
          guidePartenaireUrl,
        },
      );

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.guide",
          cible: logementId,
          ref: logement.code,
          payload: {
            guidePartenaire: Boolean(guidePartenaireUrl),
          },
        }),
      );

      return {
        ok: true,
        action: "guide",
        message: t.lgGuideEnregistre,
      };
    } catch (erreur) {
      logErreur("logement.guide", erreur, { tenantId, logementId });
      return fail(500, {
        ok: false,
        action: "guide",
        message: t.lgErreurInattendue,
      });
    }
  },

  /**
   * Rattachement du logement au site (box HA de l'appartement). C'est le lien
   * qui route les commandes vers le bon agent local ; sans site, les actions
   * Wi-Fi restent directes ou en repli manuel.
   */
  site: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsDetails(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );

    const logement = await new DrizzleLogementRepository().trouverParId(
      tenantId,
      logementId,
    );
    if (!logement) error(404, messageLogementIntrouvable(langue));

    const siteId = String(donnees.get("siteId") ?? "").trim();
    if (siteId) {
      const site = await new DrizzlePortesRepository().trouverSite(
        tenantId,
        siteId,
      );
      if (!site) {
        return fail(400, {
          ok: false,
          action: "site",
          message: t.lgSiteInconnu,
        });
      }
    }

    try {
      await new DrizzleLogementRepository().definirSite(
        tenantId,
        logementId,
        siteId || null,
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.site",
          cible: logementId,
          ref: logement.code,
          payload: { siteId: siteId || null },
        }),
      );
      return {
        ok: true,
        action: "site",
        message: t.lgSiteEnregistre,
      };
    } catch (erreur) {
      logErreur("logement.site", erreur, { tenantId, logementId });
      return fail(500, {
        ok: false,
        action: "site",
        message: t.lgErreurInattendue,
      });
    }
  },

  /**
   * Rotation de la clé WiFi invité sur la box du logement (Freebox/Livebox).
   * La clé est écrite dans `wifi_ssid`/`wifi_password`, source du guide ; le
   * suivi (`externalId`, `expireLe`) permet de révoquer et de réutiliser.
   * Toute panne de box conserve la clé existante : aucun séjour bloqué.
   */
  rotationWifi: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsDetails(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );

    const logement = await new DrizzleLogementRepository().trouverParId(
      tenantId,
      logementId,
    );
    if (!logement) error(404, messageLogementIntrouvable(langue));

    const depart =
      String(donnees.get("depart") ?? "").trim() || jourParis();
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(depart)) {
      return fail(400, {
        ok: false,
        action: "wifi",
        message: t.lgDateFinInvalide,
      });
    }

    // Agent local : la box vit dans l'appartement, LCD est hébergé dehors.
    // On met la rotation en file ; l'agent l'exécute sur le LAN et poste le
    // résultat, que LCD applique au guide. Attente courte : si l'agent est
    // hors ligne, l'action est « transmise », jamais présentée comme faite.
    const site = logement.siteId
      ? await new DrizzlePortesRepository().trouverSite(
          tenantId,
          logement.siteId,
        )
      : null;
    if (siteAvecAgent(site)) {
      try {
        const repo = new DrizzleCommandesLocalesRepository();
        const refBase = refRotationWifi(logement.id, depart);
        const existante = await repo.trouver(tenantId, site.id, refBase);
        const ref =
          existante &&
          (existante.statut === "echec" || existante.statut === "expiree")
            ? `${refBase}:${randomUUID()}`
            : refBase;

        await enfilerRotationWifi({
          tenantId,
          siteId: site.id,
          logementId,
          ref,
          acteur: session.user.email,
          payload: payloadRotation(logement, {
            depart,
            dureeHeures: dureeCleHeures({ depart }),
            libelle: `LCD ${logement.code} · ${depart}`,
          }),
          repo,
        });

        const commande = await attendreCommande(tenantId, site.id, ref, {
          repo,
        });
        if (
          !commande ||
          commande.statut === "en_attente" ||
          commande.statut === "en_cours"
        ) {
          return {
            ok: true,
            action: "wifi",
            message: t.lgWifiCommandeAgent,
          };
        }
        if (commande.statut === "expiree") {
          return fail(503, {
            ok: false,
            action: "wifi",
            message: t.lgWifiAgentInjoignable,
          });
        }
        if (commande.statut === "echec") {
          return fail(502, {
            ok: false,
            action: "wifi",
            message: t.lgWifiBoxRefusRotation,
          });
        }

        const resultat = lireResultatWifiInvite(commande.resultat);
        if (resultat?.statut === "rotation") {
          return {
            ok: true,
            action: "wifi",
            message: commande.appliqueLe
              ? t.lgWifiClePosee
              : t.lgWifiCleCreee,
          };
        }
        if (resultat?.statut === "conservee") {
          return {
            ok: true,
            action: "wifi",
            message:
              resultat.motif === "encore_valable"
                ? t.lgWifiCleConservee
                : t.lgWifiBoxIndisponible,
          };
        }
        return fail(503, {
          ok: false,
          action: "wifi",
          message: t.lgWifiAucuneBox,
        });
      } catch (erreur) {
        logErreur("logement.wifi_rotation_agent", erreur, {
          tenantId,
          logementId,
        });
        return fail(500, {
          ok: false,
          action: "wifi",
          message: t.lgWifiErreurPreparation,
        });
      }
    }

    try {
      const box = creerFabriqueWifiInvite(env.WIFI_BOX_CONFIG).pourLogement(
        logement.code,
      );
      const resultat = await new GererWifiInvite(box).executer({
        logementId: logement.id,
        depart,
        ssidActuel: logement.wifiSsid ?? null,
        cleActuelle: logement.wifiPassword ?? null,
        expireActuelle: logement.wifiInviteExpireLe?.toISOString() ?? null,
        externalIdActuel: logement.wifiInviteExternalId ?? null,
        libelle: `LCD ${logement.code} · ${depart}`,
      });

      if (resultat.statut === "rotation") {
        await new DrizzleLogementRepository().mettreAJourWifiInvite(
          tenantId,
          logementId,
          {
            ssid: resultat.ssid || logement.wifiSsid || "",
            cle: resultat.cle,
            externalId: resultat.externalId,
            expireLe: new Date(resultat.expireLe),
          },
        );
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: "logement.wifi_rotation",
            cible: logementId,
            ref: logement.code,
            // Jamais la clé en clair dans le journal.
            payload: {
              externalId: resultat.externalId,
              expireLe: resultat.expireLe,
            },
          }),
        );
        return {
          ok: true,
          action: "wifi",
          message: t.lgWifiClePosee,
        };
      }

      if (resultat.statut === "conservee") {
        return {
          ok: true,
          action: "wifi",
          message:
            resultat.motif === "encore_valable"
              ? t.lgWifiCleConservee
              : t.lgWifiBoxIndisponible,
        };
      }

      return fail(503, {
        ok: false,
        action: "wifi",
        message: t.lgWifiAucuneBox,
      });
    } catch (erreur) {
      logErreur("logement.wifi_rotation", erreur, { tenantId, logementId });
      return fail(500, {
        ok: false,
        action: "wifi",
        message: t.lgWifiErreurRotation,
      });
    }
  },

  /**
   * Réseau principal de la box : enregistrement dans LCD, et changement sur
   * la box quand `cible=box`. Le changement est disruptif : tous les appareils
   * du propriétaire devront se reconnecter avec la nouvelle clé.
   */
  wifiPrincipal: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsDetails(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );

    const logement = await new DrizzleLogementRepository().trouverParId(
      tenantId,
      logementId,
    );
    if (!logement) error(404, messageLogementIntrouvable(langue));

    const ssid = String(donnees.get("wifiPrincipalSsid") ?? "").trim();
    const cle = String(donnees.get("wifiPrincipalPassword") ?? "").trim();
    if (!ssidPrincipalValide(ssid)) {
      return fail(400, {
        ok: false,
        action: "wifiPrincipal",
        message: t.lgSsidInvalide,
      });
    }
    if (!cleValide(cle)) {
      return fail(400, {
        ok: false,
        action: "wifiPrincipal",
        message: t.lgClePrincipaleInvalide,
      });
    }

    const surBox = donnees.get("cible") === "box";
    let ssidApplique = ssid;
    let cleAppliquee = cle;

    if (surBox) {
      // Agent local : même inversion que la rotation. La commande porte le
      // SSID et la clé voulus ; l'agent agit sur la box et rend les valeurs
      // réellement appliquées, que LCD enregistre ensuite.
      const site = logement.siteId
        ? await new DrizzlePortesRepository().trouverSite(
            tenantId,
            logement.siteId,
          )
        : null;
      if (siteAvecAgent(site)) {
        try {
          const repo = new DrizzleCommandesLocalesRepository();
          const ref = `wifi-principal:${logement.id}:${randomUUID()}`;
          await enfilerChangementPrincipal({
            tenantId,
            siteId: site.id,
            logementId,
            ref,
            acteur: session.user.email,
            payload: {
              logementCode: logement.code,
              ssid,
              cle,
              cleWifiPrincipale:
                logement.wifiPrincipalPassword ?? undefined,
            },
            repo,
          });
          const commande = await attendreCommande(tenantId, site.id, ref, {
            repo,
          });
          if (
            !commande ||
            commande.statut === "en_attente" ||
            commande.statut === "en_cours"
          ) {
            return {
              ok: true,
              action: "wifiPrincipal",
              message: t.lgReseauCommandeAgent,
            };
          }
          if (commande.statut === "expiree") {
            return fail(503, {
              ok: false,
              action: "wifiPrincipal",
              message: t.lgReseauAgentInjoignable,
            });
          }
          if (commande.statut === "echec") {
            return fail(502, {
              ok: false,
              action: "wifiPrincipal",
              message: t.lgReseauBoxRefus,
            });
          }
          return {
            ok: true,
            action: "wifiPrincipal",
            message: commande.appliqueLe
              ? t.lgReseauChange
              : t.lgReseauSynchronisation,
          };
        } catch (erreur) {
          logErreur("logement.wifi_principal_agent", erreur, {
            tenantId,
            logementId,
          });
          return fail(500, {
            ok: false,
            action: "wifiPrincipal",
            message: t.lgWifiErreurPreparation,
          });
        }
      }

      try {
        const box = creerFabriqueWifiInvite(env.WIFI_BOX_CONFIG).pourLogement(
          logement.code,
          // Repli des identifiants d'administration : la clé d'étiquette
          // encore stockée dans LCD avant le changement.
          { cleWifiPrincipale: logement.wifiPrincipalPassword ?? undefined },
        );
        if (!box || !aWifiPrincipal(box)) {
          return fail(503, {
            ok: false,
            action: "wifiPrincipal",
            message: t.lgReseauAucuneBox,
          });
        }
        const applique = await box.changerReseauPrincipal({ ssid, cle });
        ssidApplique = applique.ssid || ssid;
        cleAppliquee = applique.cle || cle;
      } catch (erreur) {
        logErreur("logement.wifi_principal_box", erreur, {
          tenantId,
          logementId,
        });
        return fail(502, {
          ok: false,
          action: "wifiPrincipal",
          message: t.lgReseauBoxRefusSansAgent,
        });
      }
    }

    try {
      await new DrizzleLogementRepository().mettreAJourWifiPrincipal(
        tenantId,
        logementId,
        { ssid: ssidApplique, password: cleAppliquee },
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.wifi_principal",
          cible: logementId,
          ref: logement.code,
          // Jamais la clé en clair dans le journal.
          payload: { surBox },
        }),
      );
      return {
        ok: true,
        action: "wifiPrincipal",
        message: surBox ? t.lgReseauChange : t.lgReseauEnregistre,
      };
    } catch (erreur) {
      logErreur("logement.wifi_principal", erreur, { tenantId, logementId });
      return fail(500, {
        ok: false,
        action: "wifiPrincipal",
        message: t.lgErreurInattendue,
      });
    }
  },

  /**
   * Numéro d'enregistrement de location courte durée et obligation de la
   * commune (spec 011, FR-015). Une saisie refusée est renvoyée avec ses
   * valeurs : l'écran réaffiche ce que l'hôte a tapé et le motif traduit.
   */
  enregistrement: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const numeroEnregistrement = String(donnees.get("numeroEnregistrement") ?? "");
    const enregistrementObligatoire =
      donnees.get("enregistrementObligatoire") === "on";
    const t = traductionsDetails(langueRequete(event));
    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );
    try {
      const logement = await new DefinirEnregistrementLogement(
        new DrizzleLogementRepository(),
      ).executer({
        tenantId,
        logementId,
        numeroEnregistrement,
        enregistrementObligatoire,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.enregistrement",
          cible: logementId,
          ref: logement.code,
          payload: {
            enregistrementObligatoire,
            numeroRenseigne: Boolean(logement.numeroEnregistrement),
          },
        }),
      );
      return {
        ok: true,
        action: "enregistrement",
        message: t.enrOk,
        numeroEnregistrement: logement.numeroEnregistrement ?? "",
        enregistrementObligatoire: logement.enregistrementObligatoire ?? false,
      };
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        return fail(400, {
          ok: false,
          action: "enregistrement",
          message:
            erreur.code === "ENREGISTREMENT_PUBLICATION"
              ? t.enrErreurPublie
              : t.enrErreurNumero,
          numeroEnregistrement,
          enregistrementObligatoire,
        });
      }
      logErreur("logement.enregistrement", erreur, { tenantId, logementId });
      return fail(500, {
        ok: false,
        action: "enregistrement",
        message: t.lgErreurInattendue,
        numeroEnregistrement,
        enregistrementObligatoire,
      });
    }
  },
} satisfies Actions;
