/**
 * Agent local de l'appartement — parcours complet sans matériel :
 *
 *   admin → site appairé (jeton) → logement rattaché au site
 *   → rotation Wi-Fi mise en file (LCD ne joint pas la box)
 *   → l'agent (simulé par l'API) réclame la commande
 *   → il poste le résultat → LCD écrit la clé et le guide l'affiche.
 *
 * Le test ne dépend d'aucune box réelle : il prouve la file, l'authentification
 * par jeton de site et l'application du résultat. Le projet « sans-js » est
 * ignoré : le parcours attend volontairement l'expiration de l'attente courte.
 */
import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!";

test("agent local : appairage, Wi-Fi et commande Home Assistant", async ({
  page,
}) => {
  test.skip(
    test.info().project.name === "sans-js",
    "parcours agent en JavaScript",
  );
  test.setTimeout(120_000);
  const suffixe = Date.now().toString().slice(-8);
  const codeSite = `e2e-site-${suffixe}`;
  const nomSite = `Appartement E2E ${suffixe}`;
  const codeLogement = `e2e-agent-${suffixe}`;
  const nomLogement = `Logement agent ${suffixe}`;
  const ssidAgent = `LCD-Agent-${suffixe}`;
  const cleAgent = `AgentCle${suffixe}`;

  await page.goto("/login");
  await page.fill('input[name="email"][autocomplete="username"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  // 1. Site + jeton d'agent.
  await page.goto("/hote/portes");
  await page.fill('form[action="?/creerSite"] input[name="code"]', codeSite);
  await page.fill('form[action="?/creerSite"] input[name="nom"]', nomSite);
  await page.fill(
    'form[action="?/creerSite"] input[name="boxId"]',
    `box-${suffixe}`,
  );
  await page.fill(
    'form[action="?/creerSite"] input[name="baseUrl"]',
    `https://e2e-${suffixe}.example`,
  );
  await page.click('form[action="?/creerSite"] button[type="submit"]');
  await expect(page.getByText(`${nomSite}`).first()).toBeVisible();

  const carte = page.locator("section", { hasText: nomSite });
  await carte.getByRole("button", { name: "Appairer / renouveler le jeton" }).click();
  const jeton = (await carte.locator("code").textContent())?.trim() ?? "";
  expect(jeton).toMatch(/^lcd_agent_/);

  // 2. Logement rattaché au site.
  await page.goto("/hote/logements");
  await page.fill('input[name="code"]', codeLogement);
  await page.fill('input[name="nom"]', nomLogement);
  await page.getByRole("button", { name: "Créer le logement" }).click();
  await expect(page.getByText(`Logement « ${codeLogement} » créé.`)).toBeVisible();

  await page.goto("/hote/planning");
  const choix = page.locator('form[action^="?/creer"] select[name="logementId"]');
  await choix.selectOption({ label: `${nomLogement} (${codeLogement})` });
  const logementId = await choix.inputValue();

  await page.goto(`/hote/logements/${logementId}`);
  await page.selectOption('form[action="?/site"] select[name="siteId"]', {
    label: `${nomSite} (${codeSite})`,
  });
  await page.click('form[action="?/site"] button[type="submit"]');
  await expect(page.getByText("Site du logement enregistré.")).toBeVisible();

  // 3. L'agent interroge LCD : aucune commande au départ.
  const base = new URL(page.url()).origin;
  // `fetch` sans cookie : l'agent s'authentifie uniquement par son jeton.
  async function agentPost(
    chemin: string,
    corps: unknown,
  ): Promise<{ statut: number; corps: unknown }> {
    const reponse = await fetch(`${base}${chemin}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${jeton}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(corps),
    });
    const texte = await reponse.text();
    return { statut: reponse.status, corps: texte ? JSON.parse(texte) : null };
  }

  const vide = await agentPost("/api/agent/commandes", {
    agent: "e2e-agent",
    limite: 5,
  });
  expect(vide.statut).toBe(200);
  expect((vide.corps as { commandes: unknown[] }).commandes).toHaveLength(0);

  // 4. Rotation depuis l'écran : LCD met la commande en file et rend la main.
  await page.fill(
    'form[action="?/rotationWifi"] input[name="depart"]',
    new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
  );
  await page.getByRole("button", { name: "Tourner la clé maintenant" }).click();
  await expect(
    page.getByText(
      "Commande transmise à l’agent local de l’appartement. La clé sera mise à jour dès sa prochaine synchronisation.",
    ),
  ).toBeVisible({ timeout: 35_000 });

  // 5. L'agent réclame puis rend un résultat de rotation.
  const lot = await agentPost("/api/agent/commandes", {
    agent: "e2e-agent",
    limite: 5,
  });
  expect(lot.statut).toBe(200);
  const corps = lot.corps as {
    commandes: Array<{
      ref: string;
      type: string;
      payload: Record<string, unknown>;
    }>;
  };
  expect(corps.commandes).toHaveLength(1);
  const commande = corps.commandes[0]!;
  expect(commande.type).toBe("wifi_invite_creer");
  expect(commande.payload.logementCode).toBe(codeLogement);

  const resultat = await agentPost(
    `/api/agent/commandes/${encodeURIComponent(commande.ref)}/resultat`,
    {
      agent: "e2e-agent",
      statut: "reussie",
      resultat: {
        statut: "rotation",
        cle: cleAgent,
        ssid: ssidAgent,
        expireLe: new Date(Date.now() + 86_400_000).toISOString(),
        externalId: `e2e-invite-${suffixe}`,
      },
    },
  );
  expect(resultat.statut).toBe(200);
  expect((resultat.corps as { applique: boolean }).applique).toBe(true);

  // 6. LCD a écrit la clé ; l'écran montre la commande réussie.
  await page.reload();
  await expect(page.locator('input[name="wifiSsid"]')).toHaveValue(ssidAgent);
  await expect(page.locator('input[name="wifiPassword"]')).toHaveValue(cleAgent);
  await expect(page.getByText("Réussie").first()).toBeVisible();

  // 7. Commande Home Assistant : LCD la met aussi en file, l'agent l'exécute.
  async function agentClaim(attenteMs: number): Promise<{
    commandes: Array<{
      ref: string;
      type: string;
      payload: Record<string, unknown>;
    }>;
  }> {
    const reponse = await agentPost("/api/agent/commandes", {
      agent: "e2e-agent",
      limite: 5,
      attenteMs,
    });
    expect(reponse.statut).toBe(200);
    return reponse.corps as {
      commandes: Array<{
        ref: string;
        type: string;
        payload: Record<string, unknown>;
      }>;
    };
  }

  // La requête HTTP attend la fin de la séquence ; l'agent la sert en parallèle.
  const promesseHa = page.request.post(`${base}/api/ha/commander`, {
    data: {
      logementId,
      capacite: "ouvrir_porte",
      cible: "hall",
      valeur: true,
      confirme: true,
      ref: `e2e-ha-${suffixe}`,
    },
  });

  const lecture = await agentClaim(10_000);
  expect(lecture.commandes).toHaveLength(1);
  const commandeLecture = lecture.commandes[0]!;
  expect(commandeLecture.type).toBe("ha_lire");
  expect(commandeLecture.payload.entites).toEqual(["hall"]);
  const resultatLecture = await agentPost(
    `/api/agent/commandes/${encodeURIComponent(commandeLecture.ref)}/resultat`,
    {
      agent: "e2e-agent",
      statut: "reussie",
      resultat: { etats: { hall: "on" } },
    },
  );
  expect(resultatLecture.statut).toBe(200);

  const commandeHa = await agentClaim(10_000);
  expect(commandeHa.commandes).toHaveLength(1);
  const aExecuter = commandeHa.commandes[0]!;
  expect(aExecuter.type).toBe("ha_commander");
  expect(aExecuter.payload).toMatchObject({
    domaine: "script",
    service: "unlock_garde",
    cible: "hall",
    confirme: true,
  });
  const resultatHa = await agentPost(
    `/api/agent/commandes/${encodeURIComponent(aExecuter.ref)}/resultat`,
    {
      agent: "e2e-agent",
      statut: "reussie",
      resultat: { ok: true },
    },
  );
  expect(resultatHa.statut).toBe(200);

  const reponseHa = await promesseHa;
  expect(reponseHa.status()).toBe(200);
  const issueHa = (await reponseHa.json()) as { outcome: string };
  expect(issueHa.outcome).toBe("performed");
});
