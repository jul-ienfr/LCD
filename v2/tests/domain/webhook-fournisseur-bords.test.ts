import { describe, expect, it } from "vitest";
import { extraireProprieteExterne } from "@/domain/webhook-fournisseur";

/**
 * Webhook fournisseur — branches de bord (couverture 100 %).
 */
describe("webhook-fournisseur : bords", () => {
  it("ignore un identifiant de propriété vide puis lit un objet imbriqué", () => {
    // La clé `property_id` existe mais est vide : elle ne doit pas arrêter la
    // recherche, qui continue vers l'objet `property` plus bas.
    const propriete = extraireProprieteExterne(
      JSON.stringify({
        property_id: "   ",
        property: { id: "prop-42" },
      }),
    );
    expect(propriete).toBe("prop-42");
  });

  it("ignore un objet propriété dont l'identifiant est vide", () => {
    const propriete = extraireProprieteExterne(
      JSON.stringify({
        property: { id: "  " },
        metadata: { listing_id: "listing-7" },
      }),
    );
    expect(propriete).toBe("listing-7");
  });

  it("retourne null pour un corps non JSON", () => {
    expect(extraireProprieteExterne("pas du json")).toBeNull();
  });

  it("lit un identifiant de propriété numérique", () => {
    expect(
      extraireProprieteExterne(JSON.stringify({ property: { id: 4242 } })),
    ).toBe("4242");
    expect(
      extraireProprieteExterne(JSON.stringify({ hotel_id: 77 })),
    ).toBe("77");
  });

  it("ignore un objet propriété dont l'identifiant n'est ni texte ni nombre", () => {
    expect(
      extraireProprieteExterne(
        JSON.stringify({ property: { id: true }, autre: "rien" }),
      ),
    ).toBeNull();
  });
});
