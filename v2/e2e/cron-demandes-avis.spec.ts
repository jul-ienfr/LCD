import { expect, test } from "@playwright/test";
import postgres from "postgres";

const CRON_SECRET = process.env.CRON_SECRET ?? "";
const SUFFIX = Date.now();

function jourParis(offsetJours = 0): string {
  const base = new Date();
  base.setUTCDate(base.getUTCDate() + offsetJours);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
  }).format(base);
}

let sql: ReturnType<typeof postgres> | null = null;
let reservationJ1 = "";
let reservationJ7 = "";

test.beforeAll(async () => {
  const url =
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgres://lcd:lcd@127.0.0.1:5432/lcd";
  sql = postgres(url, { max: 1, prepare: false });
  const [tenant] = (await sql`
    select id from tenants where slug = 'lcd' limit 1
  `) as [{ id: string }?];
  if (!tenant) throw new Error("Tenant lcd absent : lancer db:seed.");
  const [logement] = (await sql`
    select id from logements where tenant_id = ${tenant.id} limit 1
  `) as [{ id: string }?];
  if (!logement) throw new Error("Aucun logement pour le tenant lcd.");

  const [j1] = (await sql`
    insert into reservations
      (tenant_id, logement_id, ref, client_nom, client_email, voyageurs,
       debut, fin, statut, montant_centimes, source)
    values
      (${tenant.id}, ${logement.id}, ${`CRON-AVIS-J1-${SUFFIX}`}, 'Avis J1',
       'sans-arobase', 2, ${jourParis(-4)}, ${jourParis(-1)}, 'confirmee',
       40000, 'direct')
    returning id
  `) as [{ id: string }];
  reservationJ1 = j1.id;

  const [j7] = (await sql`
    insert into reservations
      (tenant_id, logement_id, ref, client_nom, client_email, voyageurs,
       debut, fin, statut, montant_centimes, source)
    values
      (${tenant.id}, ${logement.id}, ${`CRON-AVIS-J7-${SUFFIX}`}, 'Avis J7',
       'sans-arobase', 2, ${jourParis(-10)}, ${jourParis(-7)}, 'confirmee',
       40000, 'direct')
    returning id
  `) as [{ id: string }];
  reservationJ7 = j7.id;

  await sql`
    insert into avis_voyageur
      (tenant_id, logement_id, reservation_id, ref, statut)
    values
      (${tenant.id}, ${logement.id}, ${reservationJ7}, ${`invite-${SUFFIX}`},
       'invite')
  `;
});

test.afterAll(async () => {
  if (!sql) return;
  await sql`delete from reservations where ref like ${`CRON-AVIS-%-${SUFFIX}`}`;
  await sql.end();
  sql = null;
});

test("cron demandes d'avis : invitation J+1 et rappel J+7 sans email", async ({
  request,
}) => {
  test.skip(!CRON_SECRET, "CRON_SECRET absent.");
  const reponse = await request.post("/api/cron/demandes-avis", {
    headers: {
      authorization: `Bearer ${CRON_SECRET}`,
      "content-type": "application/json",
    },
    data: {},
  });
  expect(reponse.status()).toBe(200);
  const corps = (await reponse.json()) as {
    ok: boolean;
    invitesCrees: number;
    sansEmail: number;
  };
  expect(corps.ok).toBe(true);
  expect(corps.invitesCrees).toBeGreaterThanOrEqual(1);
  expect(corps.sansEmail).toBeGreaterThanOrEqual(1);

  const invitations = await sql!`
    select statut, rappel_envoye_le
    from avis_voyageur
    where reservation_id = ${reservationJ1}
  `;
  expect(invitations).toHaveLength(1);
  expect(invitations[0]?.statut).toBe("invite");
  expect(invitations[0]?.rappel_envoye_le).toBeNull();

  const rappels = await sql!`
    select rappel_envoye_le from avis_voyageur
    where reservation_id = ${reservationJ7}
  `;
  expect(rappels[0]?.rappel_envoye_le).toBeNull();
});
