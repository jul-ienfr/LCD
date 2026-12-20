import { expect, test } from "@playwright/test";
import postgres from "postgres";

const SUFFIX = Date.now();
const SLUG_BLOG = `article-test-${SUFFIX}`;
const SLUG_VILLE = `ville-test-${SUFFIX}`;
const QUESTION = `Faut-il apporter des draps ? ${SUFFIX}`;

let sql: ReturnType<typeof postgres> | null = null;
let tenantId = "";
let siteId = "";

test.beforeAll(async () => {
  const url =
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgres://lcd:lcd@127.0.0.1:5432/lcd";
  sql = postgres(url, { max: 1, prepare: false });
  const [site] = (await sql`
    select s.id, s.tenant_id
    from sites_tenants s
    join tenants t on t.id = s.tenant_id
    where t.slug = 'demo-site' and s.statut = 'publie'
    limit 1
  `) as [{ id: string; tenant_id: string }?];
  if (!site) throw new Error("Site demo-site absent : lancer db:seed.");
  siteId = site.id;
  tenantId = site.tenant_id;

  const [article] = (await sql`
    insert into pages_site (tenant_id, site_id, slug, type, statut, seo, langues, publie_at)
    values (${tenantId}, ${siteId}, ${SLUG_BLOG}, 'blog', 'publie',
      ${sql.json({ title: `Article ${SUFFIX}`, description: "Un conseil de séjour.", ogImage: null })},
      ${sql.json({ fr: "Article" })}, now())
    returning id
  `) as [{ id: string }];
  await sql`
    insert into sections_site (tenant_id, page_id, type, position, contenu)
    values (${tenantId}, ${article.id}, 'description', 0,
      ${sql.json({ titre: "Préparer son séjour", texte: `Texte de l'article ${SUFFIX}.` })})
  `;

  const [faq] = (await sql`
    insert into pages_site (tenant_id, site_id, slug, type, statut, seo, langues, publie_at)
    values (${tenantId}, ${siteId}, ${`faq-${SUFFIX}`}, 'faq', 'publie',
      ${sql.json({ title: "FAQ", description: "", ogImage: null })},
      ${sql.json({ fr: "FAQ" })}, now())
    returning id
  `) as [{ id: string }];
  await sql`
    insert into sections_site (tenant_id, page_id, type, position, contenu)
    values (${tenantId}, ${faq.id}, 'faq', 0,
      ${sql.json({ titre: "Questions", items: [{ question: QUESTION, reponse: "Oui, le linge est fourni." }] })})
  `;

  await sql`
    insert into pages_site (tenant_id, site_id, slug, type, statut, seo, langues, publie_at)
    values (${tenantId}, ${siteId}, ${SLUG_VILLE}, 'ville', 'publie',
      ${sql.json({ title: `Ville ${SUFFIX}`, description: "À visiter.", ogImage: null })},
      ${sql.json({ fr: "Ville" })}, now())
  `;
});

test.afterAll(async () => {
  if (!sql) return;
  await sql`delete from pages_site where slug in (${SLUG_BLOG}, ${SLUG_VILLE}, ${`faq-${SUFFIX}`})`;
  await sql.end();
  sql = null;
});

test("site : blog, FAQ et villes", async ({ page }) => {
  await page.goto("/site/demo-site/blog");
  await expect(page.getByRole("link", { name: `Article ${SUFFIX}` })).toBeVisible();
  await page.getByRole("link", { name: `Article ${SUFFIX}` }).click();
  await expect(page.getByRole("heading", { name: `Article ${SUFFIX}` })).toBeVisible();
  await expect(page.getByText(`Texte de l'article ${SUFFIX}.`)).toBeVisible();

  await page.goto("/site/demo-site/faq");
  await expect(page.getByText(QUESTION)).toBeVisible();
  await expect(page.getByText("Oui, le linge est fourni.")).toBeHidden();
  await page.getByText(QUESTION).click();
  await expect(page.getByText("Oui, le linge est fourni.")).toBeVisible();

  await page.goto("/site/demo-site/villes");
  await expect(page.getByRole("link", { name: `Ville ${SUFFIX}` })).toBeVisible();
  await page.getByRole("link", { name: `Ville ${SUFFIX}` }).click();
  await expect(page.getByRole("heading", { name: `Ville ${SUFFIX}` })).toBeVisible();
});
