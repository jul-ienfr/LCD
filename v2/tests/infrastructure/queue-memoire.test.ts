import { describe, expect, it } from "vitest";
import { QueueMemoire } from "@/infrastructure/adapters/queue-memoire";

/**
 * File mémoire : développement et tests uniquement. Elle doit respecter le
 * même contrat que `QueueOutbox` (identifiant stable, clé d'idempotence,
 * exécution différée) pour qu'un cas d'usage testé ici se comporte pareil en
 * production.
 */

describe("file de jobs en mémoire", () => {
  it("rend un identifiant et conserve le job", async () => {
    const file = new QueueMemoire();
    const id = await file.enqueue("relance-facture", { factureId: "f-1" });
    expect(id).toMatch(/^[0-9a-f-]{36}$/u);
    expect(file.vider()).toMatchObject([
      { nom: "relance-facture", payload: { factureId: "f-1" } },
    ]);
  });

  it("réutilise la clé d'idempotence comme identifiant", async () => {
    const file = new QueueMemoire();
    const id = await file.enqueue(
      "sync-fournisseur",
      { logementId: "l-1" },
      { idempotencyKey: "sync:l-1" },
    );
    expect(id).toBe("sync:l-1");
  });

  it("respecte la date d'exécution demandée", async () => {
    const file = new QueueMemoire();
    const runAt = new Date("2026-12-02T09:00:00Z");
    await file.enqueue("rappel", { sejourId: "s-1" }, { runAt });
    const [job] = file.vider();
    expect(job?.executeLe).toEqual(runAt);
  });

  it("vide la file une seule fois", async () => {
    const file = new QueueMemoire();
    await file.enqueue("a", {});
    await file.enqueue("b", {});
    expect(file.vider()).toHaveLength(2);
    expect(file.vider()).toHaveLength(0);
  });
});
