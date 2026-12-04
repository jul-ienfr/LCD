import { error, fail } from "@sveltejs/kit";
import { urlGuidePartenaireValide } from "@/domain/logement";
import { exigerGestionLogement, peutVoirLogement } from "@/domain/perimetre";
import { cleValide, ssidPrincipalValide } from "@/domain/wifi-invite";
import { GererWifiInvite } from "@/application/use-cases/gerer-wifi-invite";
import { aWifiPrincipal } from "@/application/ports/wifi-invite";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { creerFabriqueWifiInvite } from "@/infrastructure/adapters/wifi-invite";
import { creerTokenCalendrier } from "@/lib/calendrier-token";
import { jourParis } from "@/lib/date-paris";
import { env } from "@/lib/env";
import { traductionsDetails } from "@/lib/i18n-details";
import { logErreur } from "@/lib/logger";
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

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  // Périmètre : la fiche d'un logement hors périmètre répond 404, comme s'il
  // n'existait pas. Aucun écran ne révèle le parc d'un autre gestionnaire.
  if (!peutVoirLogement(await perimetreDeSession(session, tenantId), event.params.id)) {
    error(404, "Logement introuvable");
  }
  const logement = await new DrizzleLogementRepository().trouverParId(
    tenantId,
    event.params.id,
  );
  if (!logement) error(404, "Logement introuvable");

  const token = creerTokenCalendrier({
    tenantId,
    logementId: logement.id,
  });
  const urlCalendrier = `${baseCalendrier()}/hote/logements/${logement.id}/calendrier?t=${encodeURIComponent(token)}`;

  return {
    t: traductionsDetails(langueRequete(event)),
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
    },
    /** Date proposée par défaut pour la rotation de clé WiFi (aujourd'hui). */
    departDefaut: jourParis(),
    urlCalendrier,
  };
};

export const actions = {
  guide: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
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
        message: "Heure de check-in invalide (HH:MM).",
      });
    }

    const logement = await new DrizzleLogementRepository().trouverParId(
      tenantId,
      logementId,
    );
    if (!logement) error(404, "Logement introuvable");

    const guidePartenaireUrl = texteOuNull(
      donnees.get("guidePartenaireUrl"),
      500,
    );
    if (guidePartenaireUrl && !urlGuidePartenaireValide(guidePartenaireUrl)) {
      return fail(400, {
        ok: false,
        action: "guide",
        message:
          "L’URL du guide partenaire doit être en HTTPS, sans identifiants.",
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
        message: "Guide du logement enregistré.",
      };
    } catch (erreur) {
      logErreur("logement.guide", erreur, { tenantId, logementId });
      return fail(500, {
        ok: false,
        action: "guide",
        message: "Erreur inattendue. Réessayez.",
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
    if (!logement) error(404, "Logement introuvable");

    const depart =
      String(donnees.get("depart") ?? "").trim() || jourParis();
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(depart)) {
      return fail(400, {
        ok: false,
        action: "wifi",
        message: "Date de fin de séjour invalide (AAAA-MM-JJ).",
      });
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
          message:
            "Nouvelle clé WiFi posée sur la box et enregistrée dans le guide.",
        };
      }

      if (resultat.statut === "conservee") {
        return {
          ok: true,
          action: "wifi",
          message:
            resultat.motif === "encore_valable"
              ? "La clé actuelle est encore valable : conservée."
              : "Box indisponible : la clé existante est conservée.",
        };
      }

      return fail(503, {
        ok: false,
        action: "wifi",
        message:
          "Aucune box n’est configurée pour ce logement : la clé reste manuelle.",
      });
    } catch (erreur) {
      logErreur("logement.wifi_rotation", erreur, { tenantId, logementId });
      return fail(500, {
        ok: false,
        action: "wifi",
        message: "Erreur inattendue pendant la rotation de la clé WiFi.",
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
    if (!logement) error(404, "Logement introuvable");

    const ssid = String(donnees.get("wifiPrincipalSsid") ?? "").trim();
    const cle = String(donnees.get("wifiPrincipalPassword") ?? "").trim();
    if (!ssidPrincipalValide(ssid)) {
      return fail(400, {
        ok: false,
        action: "wifiPrincipal",
        message: "SSID principal invalide (1 à 32 caractères).",
      });
    }
    if (!cleValide(cle)) {
      return fail(400, {
        ok: false,
        action: "wifiPrincipal",
        message: "Clé principale invalide (8 à 63 caractères).",
      });
    }

    const surBox = donnees.get("cible") === "box";
    let ssidApplique = ssid;
    let cleAppliquee = cle;

    if (surBox) {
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
            message:
              "Aucune box compatible n’est configurée pour ce logement : la clé n’a pas été changée.",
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
          message:
            "La box a refusé le changement : les valeurs enregistrées dans LCD n’ont pas été modifiées.",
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
        message: surBox
          ? "Réseau principal changé sur la box et enregistré dans LCD."
          : "Réseau principal enregistré dans LCD.",
      };
    } catch (erreur) {
      logErreur("logement.wifi_principal", erreur, { tenantId, logementId });
      return fail(500, {
        ok: false,
        action: "wifiPrincipal",
        message: "Erreur inattendue. Réessayez.",
      });
    }
  },
} satisfies Actions;
