import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  MESSAGE_FIL_MAX,
  SUJET_FIL_MAX,
  validerMessageFil,
  validerSujetFil,
} from "@/domain/fil-interne";

describe("fil interne — bords", () => {
  it("refuse un sujet trop long", () => {
    expect(() =>
      validerSujetFil("x".repeat(SUJET_FIL_MAX + 1)),
    ).toThrow(/limité/i);
  });

  it("refuse un message trop long", () => {
    expect(() =>
      validerMessageFil("x".repeat(MESSAGE_FIL_MAX + 1)),
    ).toThrow(/limité/i);
  });

  it("lève une erreur métier pour un message vide", () => {
    try {
      validerMessageFil("   ");
      throw new Error("aurait dû lever");
    } catch (erreur) {
      expect(erreur).toBeInstanceOf(ErreurMetier);
    }
  });
});
