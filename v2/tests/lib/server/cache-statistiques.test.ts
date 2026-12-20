import { afterEach, describe, expect, it, vi } from "vitest";
import {
  memoiserStatistiques,
  viderCacheStatistiques,
} from "@/lib/server/cache-statistiques";

describe("cache statistiques", () => {
  afterEach(() => {
    viderCacheStatistiques();
    vi.restoreAllMocks();
  });

  it("ne recalcule pas dans la fenêtre TTL", async () => {
    const calcul = vi.fn().mockResolvedValue(42);

    await expect(memoiserStatistiques("k", 1000, calcul, 100)).resolves.toBe(
      42,
    );
    await expect(memoiserStatistiques("k", 1000, calcul, 900)).resolves.toBe(
      42,
    );
    expect(calcul).toHaveBeenCalledTimes(1);
  });

  it("recalcule après expiration", async () => {
    const calcul = vi
      .fn()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2);

    await expect(memoiserStatistiques("k", 1000, calcul, 100)).resolves.toBe(
      1,
    );
    await expect(memoiserStatistiques("k", 1000, calcul, 1101)).resolves.toBe(
      2,
    );
    expect(calcul).toHaveBeenCalledTimes(2);
  });
});
