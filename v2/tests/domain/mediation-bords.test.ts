import { describe, expect, it } from "vitest";
import { mentionMediation } from "@/domain/mediation";

describe("médiation — sans médiateur", () => {
  it("ne produit aucune mention quand aucun médiateur n'est désigné", () => {
    expect(mentionMediation(null)).toBeNull();
  });
});
