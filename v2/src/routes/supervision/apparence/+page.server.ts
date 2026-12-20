import { fail, isRedirect, redirect } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import {
  accentValidePourTheme,
  normaliserApparence,
} from "@/domain/apparence/validation";
import { THEMES, estThemeValide, themeParId } from "@/domain/apparence/registre";
import { auditLogs } from "@/infrastructure/db/schema";
import { withTenant } from "@/infrastructure/db/client";
import { avecAccent } from "@/lib/apparence";
import { marque } from "@/lib/branding";
import { logErreur } from "@/lib/logger";
import { validerThemePourPublication } from "@/lib/theme/validation";
import {
  apparencePourRequete,
  enregistrerBrouillonApparence,
  lireApparenceBrouillon,
  lireVersionPubliee,
  listerVersionsApparence,
  publierApparence,
  revenirApparence,
} from "@/lib/server/apparence";
import {
  effacerCookieApercuApparence,
  poserCookieApercuApparence,
} from "@/lib/server/apercu-apparence";
import {
  requireSuperAdmin,
  tenantIdDeSession,
} from "@/lib/server/session";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsStatuts } from "@/lib/i18n-statuts";
import { traductionsApparence } from "@/lib/i18n-staff";
import { formaterMessage as tf } from "@/lib/i18n/message";

async function auditer(
  session: ReturnType<typeof requireSuperAdmin>,
  action: string,
  cible: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const tenantId = tenantIdDeSession(session);
  await withTenant(tenantId, (tx) =>
    tx.insert(auditLogs).values({
      tenantId,
      qui: session.user.email,
      action,
      cible,
      payload,
    }),
  );
}

function texte(donnees: FormData, cle: string): string {
  return String(donnees.get(cle) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const tNav = traductionsNavigation(langueRequete(event));
  const statuts = traductionsStatuts(langueRequete(event));
  const t = traductionsApparence(langue);
  requireSuperAdmin(event);
  const { apparence, apercu } = await apparencePourRequete(event);
  const [versionPubliee, brouillon, versions] = await Promise.all([
    lireVersionPubliee(),
    lireApparenceBrouillon(),
    listerVersionsApparence(30),
  ]);

  const publiee = versionPubliee
    ? normaliserApparence(versionPubliee.configuration)
    : apparence;
  const brouillonApparence = brouillon
    ? normaliserApparence(brouillon.configuration)
    : null;

  return {
    langue, tNav, t, statuts,
    apparence: brouillonApparence ?? publiee,
    publiee,
    brouillon: brouillon
      ? {
          id: brouillon.id,
          creeLe: brouillon.creeLe,
          creePar: brouillon.creePar,
        }
      : null,
    versionPubliee: versionPubliee
      ? {
          id: versionPubliee.id,
          version: versionPubliee.version,
          publieLe: versionPubliee.publieLe,
          publiePar: versionPubliee.publiePar,
          motif: versionPubliee.motif,
        }
      : null,
    versions: versions.map((version) => ({
      id: version.id,
      version: version.version,
      statut: version.statut,
      creeLe: version.creeLe,
      publieLe: version.publieLe,
      publiePar: version.publiePar,
      motif: version.motif,
      apparence: normaliserApparence(version.configuration),
    })),
    themes: THEMES,
    apercu,
  };
};

export const actions = {
  enregistrer: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsApparence(langueRequete(event));
    const donnees = await event.request.formData();
    const themeId = texte(donnees, "themeId");
    const accentActif = donnees.get("accentActif") === "on";
    const accent = accentActif ? texte(donnees, "accent") : "";

    if (!estThemeValide(themeId)) {
      return fail(400, { message: t.themeInconnu });
    }
    const theme = themeParId(themeId)!;
    if (accent && !accentValidePourTheme(accent, theme)) {
      return fail(400, {
        message: t.accentInvalide,
      });
    }

    const apparence = normaliserApparence(
      {
        themeId,
        accent,
        identite: {
          nom: texte(donnees, "nom"),
          logoUrl: texte(donnees, "logoUrl"),
          emailContact: texte(donnees, "emailContact"),
          telephoneContact: texte(donnees, "telephoneContact"),
          adresseContact: texte(donnees, "adresseContact"),
        },
      },
      { nom: marque(), logoUrl: null, emailContact: null, telephoneContact: null, adresseContact: null, accent: null },
    );

    try {
      const version = await enregistrerBrouillonApparence(
        apparence,
        session.user.email,
      );
      await auditer(session, "apparence.brouillon", version.id, {
        themeId: apparence.themeId,
        accent: apparence.accent,
      });
      return {
        ok: true,
        message: tf(t.brouillonEnregistre, { theme: theme.nom }),
      };
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("apparence.enregistrer", error);
      return fail(500, {
        message: t.enregistrementImpossible,
      });
    }
  },

  publier: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsApparence(langueRequete(event));
    const donnees = await event.request.formData();
    const motif = texte(donnees, "motif") || null;
    const brouillon = await lireApparenceBrouillon();
    if (!brouillon) {
      return fail(400, { message: t.aucunBrouillon });
    }
    try {
      const apparencePubliee = normaliserApparence(brouillon.configuration);
      const themeId = apparencePubliee.themeId;
      const theme = themeParId(themeId);
      if (!theme) {
        return fail(400, {
          message: tf(t.themeInconnuPublie, { id: themeId }),
          problemes: [],
        });
      }

      // T098/T099 — garde-fous de contraste et de cible tactile : rien n'est
      // publié si le thème n'atteint pas 4,5:1 sur les paires de texte ou si
      // les contrôles descendent sous 44 px.
      // L'accent personnalisé change les paires de contraste : on valide le
      // thème tel qu'il sera réellement affiché (sans dépendre du port serveur
      // pour rester testable hors ligne).
      const rapport = validerThemePourPublication(
        avecAccent(theme, apparencePubliee.accent),
      );
      if (!rapport.ok) {
        return fail(400, {
          message: rapport.message ?? t.publicationRefusee,
          problemes: rapport.problemes,
        });
      }

      const version = await publierApparence(
        apparencePubliee,
        session.user.email,
        motif,
      );
      effacerCookieApercuApparence(event);
      await auditer(session, "apparence.publier", version.id, {
        version: version.version,
        motif,
      });
      return {
        ok: true,
        message: tf(t.versionPublieeTout, { version: version.version }),
      };
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("apparence.publier", error);
      return fail(500, { message: t.publicationImpossible });
    }
  },

  revenir: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsApparence(langueRequete(event));
    const donnees = await event.request.formData();
    const versionId = texte(donnees, "versionId");
    const motif = texte(donnees, "motif") || null;
    if (!versionId) {
      return fail(400, { message: t.versionManquante });
    }
    try {
      const version = await revenirApparence(versionId, session.user.email, motif);
      effacerCookieApercuApparence(event);
      await auditer(session, "apparence.revenir", version.id, {
        version: version.version,
        motif,
      });
      return {
        ok: true,
        message: tf(t.versionRepubliee, { version: version.version }),
      };
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("apparence.revenir", error);
      return fail(500, { message: t.retourImpossible });
    }
  },

  apercu: async (event) => {
    const session = requireSuperAdmin(event);
    poserCookieApercuApparence(event, session.user.id);
    redirect(303, "/");
  },

  fermer: async (event) => {
    requireSuperAdmin(event);
    effacerCookieApercuApparence(event);
    redirect(303, "/supervision/apparence");
  },
} satisfies Actions;
