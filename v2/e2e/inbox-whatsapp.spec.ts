import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import postgres from "postgres";

/**
 * T120 — webhook WhatsApp de bout en bout (US5).
 *
 * Un message Meta signé crée un fil et un message visibles dans l'inbox, une
 * redélivrance ne crée aucun doublon, et une signature invalide est refusée.
 * Aucun appel Meta réel : le corps est signé avec le secret de test du serveur.
 */

const SECRET = "test-whatsapp-secret";
const VERIFY = "test-whatsapp-verify";
const SUFFIX = Date.now();
const PHONE_ID = `PHONE-E2E-${SUFFIX}`;
const WAMID = `wamid.e2e.${SUFFIX}`;
const TELEPHONE = "33612345678";
const NOM = `Camille Webhook ${SUFFIX}`;
const TEXTE = "Bonjour depuis WhatsApp, la clé est où ?";

let sql: ReturnType<typeof postgres> | null = null;
let tenantId = "";
let filId = "";

function corpsWebhook(): string {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA-E2E",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { phone_number_id: PHONE_ID },
              contacts: [{ wa_id: TELEPHONE, profile: { name: NOM } }],
              messages: [
                {
                  from: TELEPHONE,
                  id: WAMID,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: "text",
                  text: { body: TEXTE },
                },
              ],
            },
          },
        ],
      },
    ],
  });
}

function signature(corps: string): string {
  return `sha256=${createHmac("sha256", SECRET).update(corps, "utf8").digest("hex")}`;
}

test.beforeAll(async () => {
  const url =
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgres://lcd:lcd@127.0.0.1:5432/lcd";
  sql = postgres(url, { max: 1, prepare: false });
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test";
  const [tenant] = (await sql`
    select tenant_id as id from users where email = ${email} limit 1
  `) as [{ id: string }?];
  if (!tenant) throw new Error("Admin absent : lancer db:seed.");
  tenantId = tenant.id;
  await sql`
    insert into whatsapp_configs (tenant_id, phone_number_id, actif)
    values (${tenantId}, ${PHONE_ID}, true)
  `;
});

test.afterAll(async () => {
  if (!sql) return;
  await sql`delete from whatsapp_configs where phone_number_id = ${PHONE_ID}`;
  await sql`delete from fils_voyageur where tenant_id = ${tenantId}
            and cle_regroupement = ${`tel:+${TELEPHONE}`}`;
  await sql.end();
  sql = null;
});

test("WhatsApp entrant : webhook signé, fil dans l'inbox, rejeu sans doublon", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);

  // GET de vérification Meta.
  const verification = await request.get(
    `/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=pong-${SUFFIX}`,
  );
  expect(verification.status()).toBe(200);
  expect(await verification.text()).toBe(`pong-${SUFFIX}`);

  // Signature invalide refusée.
  const refus = await request.post("/api/whatsapp/webhook", {
    headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=00" },
    data: corpsWebhook(),
  });
  expect(refus.status()).toBe(401);

  // Message signé accepté.
  const corps = corpsWebhook();
  const envoi = await request.post("/api/whatsapp/webhook", {
    headers: {
      "content-type": "application/json",
      "x-hub-signature-256": signature(corps),
    },
    data: corps,
  });
  expect(envoi.status()).toBe(200);
  expect(await envoi.json()).toMatchObject({ received: true, traites: 1 });

  const [fil] = (await sql!`
    select id from fils_voyageur
    where tenant_id = ${tenantId} and voyageur_telephone = ${`+${TELEPHONE}`}
  `) as [{ id: string }?];
  expect(fil?.id).toBeTruthy();
  filId = fil!.id;

  // Rejeu Meta : aucune seconde ligne.
  const rejeu = await request.post("/api/whatsapp/webhook", {
    headers: {
      "content-type": "application/json",
      "x-hub-signature-256": signature(corps),
    },
    data: corps,
  });
  expect(rejeu.status()).toBe(200);
  const [{ total }] = (await sql!`
    select count(*)::int as total from messages_canal where external_id = ${WAMID}
  `) as [{ total: number }];
  expect(total).toBe(1);

  // L'inbox affiche le message et le canal.
  await page.goto("/login");
  await page.fill(
    'input[name="email"][autocomplete="username"]',
    process.env.SEED_ADMIN_EMAIL ?? "admin@lcd.test",
  );
  await page.fill(
    'input[type="password"]',
    process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe-2026!",
  );
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/hote$/);

  await page.goto(`/hote/messages/fils/${filId}`);
  await expect(page.getByText(TEXTE)).toBeVisible();
  await expect(page.getByText(/WhatsApp/).first()).toBeVisible();
});
