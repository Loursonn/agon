// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { EnergyLogView } from "../EnergyLogView";
import type { BlockLogs, EnergyInterval, EnergySessionRow, EnergyStep, EnergyTarget } from "@/types/energy";
import type { DeclaredValues } from "@/lib/energy/declaredValues";

const iv = (id: string, s: number, target: EnergyTarget): EnergyInterval =>
  ({ type: "interval", id, role: "work", duration: { kind: "time", value: s }, target });

const z1z2 = {
  id: "s1", name: "Z1/Z2", session_kind: "footing", total_duration_s: 3600, total_distance_m: null,
  intervals: [iv("a", 1200, { kind: "hr_zone", zone: 1 }), iv("b", 2400, { kind: "hr_zone", zone: 2 })] as EnergyStep[],
} as unknown as EnergySessionRow;

const footing = {
  ...z1z2, id: "s2", name: "Footing 45 min", total_duration_s: 2700,
  intervals: [iv("f", 2700, { kind: "hr_zone", zone: 2 })] as EnergyStep[],
} as unknown as EnergySessionRow;

const planned: DeclaredValues = { duration: "60", runDist: { activity: "course", km: "10" }, unconfirmed: ["duree", "distance", "sport"] };
type Sent = { blocks: BlockLogs; values: DeclaredValues; met: boolean | null };

function Harness({ session, onValidate, onCancelSession }: { session: EnergySessionRow; onValidate?: (s: Sent) => void; onCancelSession?: () => void }) {
  const [blocks, setBlocks] = useState<BlockLogs>({});
  const [values, setValues] = useState(planned);
  const [met, setMet] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  return (
    <EnergyLogView
      session={session} refs={{}} blocks={blocks} onBlocks={setBlocks}
      values={values} onValues={setValues} durationHint="Prévu 60 min" criterionMet={met} onCriterionMet={setMet}
      note={note} onNote={setNote} onCancelSession={onCancelSession}
      pending={false} onBack={vi.fn()} onClose={vi.fn()} onValidate={() => onValidate?.({ blocks, values, met })}
    />
  );
}
const validate = () => fireEvent.click(screen.getByRole("button", { name: "Valider la séance" }));

describe("EnergyLogView", () => {
  it("nomme les blocs par leur contenu, aucun coché d'office", () => {
    render(<Harness session={z1z2} />);
    expect(screen.getByText("20 min à Z1")).toBeTruthy();
    expect(screen.queryByText(/Bloc 1/)).toBeNull();
    expect(screen.getAllByRole("checkbox").every((c) => c.getAttribute("aria-checked") === "false")).toBe(true);
    expect(screen.getByText("0 / 2")).toBeTruthy();
  });

  it("« Tout fait » coche tout d'un geste ; un bloc se décoche ensuite", () => {
    const onValidate = vi.fn();
    render(<Harness session={z1z2} onValidate={onValidate} />);
    fireEvent.click(screen.getByRole("button", { name: "Tout fait" }));
    expect(screen.queryByRole("button", { name: "Tout fait" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /40 min à Z2/ }));
    validate();
    expect(onValidate.mock.calls[0][0].blocks).toEqual({ a: { done: true, note: "" }, b: { done: false, note: "" } });
  });

  it("valider n'attend ni case, ni confirmation, ni critère", () => {
    const onValidate = vi.fn();
    render(<Harness session={{ ...z1z2, success_criterion: "2 blocs sans marcher" } as EnergySessionRow} onValidate={onValidate} />);
    validate();
    expect(onValidate).toHaveBeenCalledWith({ blocks: {}, values: planned, met: null });
  });

  it("le prévu est marqué ; changer la durée ne confirme que la durée", () => {
    const onValidate = vi.fn();
    render(<Harness session={z1z2} onValidate={onValidate} />);
    expect(screen.getAllByText("prévu, non confirmé")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter 5 minutes" }));
    expect(screen.getAllByText("prévu, non confirmé")).toHaveLength(2);
    validate();
    expect(onValidate.mock.calls[0][0].values).toMatchObject({ duration: "65", unconfirmed: ["distance", "sport"] });
  });

  it("« C'est bien ça » confirme tout sans changer les valeurs", () => {
    const onValidate = vi.fn();
    render(<Harness session={z1z2} onValidate={onValidate} />);
    fireEvent.click(screen.getByRole("button", { name: "C'est bien ça" }));
    expect(screen.queryByText("prévu, non confirmé")).toBeNull();
    validate();
    expect(onValidate.mock.calls[0][0].values).toEqual({ ...planned, unconfirmed: [] });
  });

  it("critère du coach : oui, puis retoucher la réponse la retire ; rien sans critère", () => {
    const onValidate = vi.fn();
    const { unmount } = render(<Harness session={{ ...z1z2, success_criterion: "2 blocs sans marcher" } as EnergySessionRow} onValidate={onValidate} />);
    fireEvent.click(screen.getByRole("radio", { name: "Oui" }));
    validate();
    expect(onValidate.mock.calls[0][0].met).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Oui" }));
    validate();
    expect(onValidate.mock.calls[1][0].met).toBeNull();
    unmount();
    render(<Harness session={z1z2} />);
    expect(screen.queryByRole("radio", { name: "Oui" })).toBeNull();
  });

  it("la note d'un bloc est repliée derrière « + note »", () => {
    const onValidate = vi.fn();
    render(<Harness session={z1z2} onValidate={onValidate} />);
    expect(screen.queryByLabelText("Note sur 20 min à Z1")).toBeNull();
    fireEvent.click(screen.getAllByText("+ note")[0]);
    fireEvent.change(screen.getByLabelText("Note sur 20 min à Z1"), { target: { value: "facile" } });
    validate();
    expect(onValidate.mock.calls[0][0].blocks.a).toEqual({ done: false, note: "facile" });
  });

  it("séance à un bloc : rien à cocher", () => {
    render(<Harness session={footing} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText(/Prévu · 45 min/)).toBeTruthy();
  });

  it("« Annuler la séance » seulement quand l'écran le propose", () => {
    const onCancel = vi.fn();
    const { rerender } = render(<Harness session={footing} />);
    expect(screen.queryByText(/Annuler la séance/)).toBeNull();
    rerender(<Harness session={footing} onCancelSession={onCancel} />);
    fireEvent.click(screen.getByText(/Annuler la séance/));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
