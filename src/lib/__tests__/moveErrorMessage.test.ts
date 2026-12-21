import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { chainMoveBlocker, moveErrorMessage } from "../moveErrorMessage";

describe("moveErrorMessage", () => {
  it("explique la plage interdite à l'athlète", () => {
    expect(moveErrorMessage(new Error("FORBIDDEN_RANGE"))).toMatch(/14 jours/);
  });

  it("nomme la séance déjà prévue le jour choisi", () => {
    const e = new ApiError("Déplacement refusé", { message: "cette séance est déjà prévue ou faite ce jour-là", code: "WORKOUT_DAY_TAKEN" });
    expect(moveErrorMessage(e, "Bas du corps")).toBe("« Bas du corps » est déjà prévue ou faite le jour choisi.");
  });

  it("explique une séance commencée, notée ou faite", () => {
    const e = new ApiError("Déplacement refusé", { message: "séance réalisée, commencée ou notée", code: "42501" });
    expect(moveErrorMessage(e)).toMatch(/commencée, notée ou faite/);
  });

  it("distingue la séance déjà réalisée à la date visée", () => {
    const e = new ApiError("Déplacement refusé", { message: "cette séance est déjà réalisée à la nouvelle date", code: "42501" });
    expect(moveErrorMessage(e, "Gainage")).toBe("« Gainage » est déjà réalisée le jour choisi.");
  });

  it("signale une séance disparue", () => {
    const e = new ApiError("Déplacement impossible", { message: "séance introuvable", code: "P0002" });
    expect(moveErrorMessage(e)).toMatch(/n'existe plus/);
  });

  it("signale une coupure réseau", () => {
    expect(moveErrorMessage(new TypeError("Failed to fetch"))).toMatch(/Pas de connexion/);
  });

  it("garde le détail d'une erreur inconnue", () => {
    expect(moveErrorMessage(new Error("boom"))).toBe("Déplacement impossible (boom).");
    expect(moveErrorMessage(null)).toBe("Déplacement impossible.");
  });
});

describe("chainMoveBlocker", () => {
  it("laisse passer des séances prévues ou manquées", () => {
    expect(chainMoveBlocker([{ name: "A", status: "planned" }, { name: "B", status: "missed" }, { name: "C" }])).toBeNull();
  });

  it("nomme la séance déjà faite ou commencée", () => {
    expect(chainMoveBlocker([{ name: "A", status: "planned" }, { name: "Fractionné", status: "completed" }]))
      .toBe("« Fractionné » est déjà commencée ou faite : déplace seulement l'autre séance.");
    expect(chainMoveBlocker([{ name: "A", status: "in_progress" }])).toMatch(/« A »/);
  });
});
