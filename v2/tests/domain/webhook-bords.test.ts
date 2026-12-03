import { describe, expect, it } from "vitest";
import { urlWebhookValide } from "@/domain/webhook";

/**
 * Webhook — branches de bord du validateur d'URL (couverture 100 %).
 */
describe("webhook : bords", () => {
  it("refuse une URL vide ou démesurément longue", () => {
    expect(urlWebhookValide("")).toBe(false);
    expect(urlWebhookValide(`https://exemple.fr/${"a".repeat(2_000)}`)).toBe(
      false,
    );
  });

  it("refuse une URL sans protocole HTTPS", () => {
    expect(urlWebhookValide("pas-une-url")).toBe(false);
    expect(urlWebhookValide("ftp://exemple.fr/hook")).toBe(false);
  });

  it("refuse des identifiants embarqués dans l'URL", () => {
    expect(urlWebhookValide("https://user:pass@exemple.fr/hook")).toBe(false);
    expect(urlWebhookValide("https://user@exemple.fr/hook")).toBe(false);
  });
});
