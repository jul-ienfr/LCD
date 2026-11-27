import { json, type RequestHandler } from "@sveltejs/kit";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import { verifierEscaladeMessagerie } from "@/lib/server/escalade-messagerie";

const handler: RequestHandler = async () => {
  const resultat = await verifierEscaladeMessagerie();
  return json({ ok: true, ...resultat });
};

export const POST = cronAvecJournal("escalade-messagerie", handler);
export const GET = POST;
