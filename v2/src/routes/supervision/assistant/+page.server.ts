import { fail, isRedirect, redirect } from "@sveltejs/kit";
import {
  INTENTIONS_ASSISTANT,
  LIBELLES_INTENTION,
  LIBELLES_TON,
  TONS_ASSISTANT,
  routerModele,
  type CodeRaisonRoutage,
} from "@/domain/assistant";
import { ErreurMetier } from "@/domain/erreurs";
import {
  enregistrerConfigurationAssistant,
  lireConfigurationAssistant,
} from "@/application/use-cases/configuration-assistant";
import { llmConfigured } from "@/infrastructure/adapters/llm-provider";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleParametresSiteRepository } from "@/infrastructure/db/repositories/parametres-site-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { requireSuperAdmin, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsAssistant } from "@/lib/i18n-staff";

function hoteUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

const CLES_INTENTION = {
  arrivee: "intentionArrivee",
  depart: "intentionDepart",
  retard: "intentionRetard",
  menage: "intentionMenage",
  avis: "intentionAvis",
} as const;

const CLES_TON = {
  chaleureux: "tonChaleureux",
  neutre: "tonNeutre",
  concis: "tonConcis",
} as const;

const CLES_RAISON: Record<CodeRaisonRoutage, string> = {
  local: "raisonLocal",
  sensible: "raisonSensible",
  chaleureux: "raisonChaleureux",
  premium: "raisonPremium",
};

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const tNav = traductionsNavigation(langue);
  const t = traductionsAssistant(langue);
  const session = requireSuperAdmin(event);
  const configuration = await lireConfigurationAssistant(
    new DrizzleParametresSiteRepository(),
  );
  const configure = llmConfigured();
  const modeleStandardEffectif =
    configuration.modeleStandard || env.LLM_MODEL;
  const modelePremiumEffectif =
    configuration.modelePremium || env.LLM_MODEL_PREMIUM || env.LLM_MODEL;

  return { tNav, t,
    email: session.user.email ?? null,
    configuration,
    fournisseur: {
      configure,
      hote: hoteUrl(env.LLM_API_URL) || null,
      modeleEnv: env.LLM_MODEL,
      modelePremiumEnv: env.LLM_MODEL_PREMIUM ?? null,
      modeleStandardEffectif,
      modelePremiumEffectif,
    },
    routage: INTENTIONS_ASSISTANT.flatMap((intention) =>
      TONS_ASSISTANT.map((ton) => {
        const routage = routerModele(intention, ton);
        return {
          intention,
          intentionLibelle: LIBELLES_INTENTION[intention],
          intentionCle: CLES_INTENTION[intention],
          ton,
          tonLibelle: LIBELLES_TON[ton],
          tonCle: CLES_TON[ton],
          niveau: routage.niveau,
          modele: routage.modele,
          modeleEffectif: configure
            ? routage.niveau === "premium"
              ? modelePremiumEffectif
              : modeleStandardEffectif
            : "local",
          raison: routage.raison,
          raisonCle: CLES_RAISON[routage.raisonCode],
          cout: routage.coutEstimeCentimes,
        };
      }),
    ),
    ok: event.url.searchParams.get("ok"),
  };
};

export const actions = {
  configurer: async (event) => {
    const session = requireSuperAdmin(event);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    try {
      const configuration = await enregistrerConfigurationAssistant(
        new DrizzleParametresSiteRepository(),
        {
          actif: donnees.get("actif") === "on",
          modeleStandard: String(donnees.get("modeleStandard") ?? ""),
          modelePremium: String(donnees.get("modelePremium") ?? ""),
        },
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email ?? "super-admin",
          action: "assistant.configurer",
          cible: "assistant",
          ref: "assistant.config",
          payload: {
            actif: configuration.actif,
            modeleStandard: configuration.modeleStandard || null,
            modelePremium: configuration.modelePremium || null,
          },
        }),
      );
      redirect(303, "/supervision/assistant?ok=config");
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("supervision.assistant.configurer", error);
      return fail(500, {
        ok: false,
        message: traductionsAssistant(langueRequete(event)).erreurEnregistrement,
      });
    }
  },
} satisfies Actions;
