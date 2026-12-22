import { describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { announceRpeValidation } from "../rpeValidation";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe("announceRpeValidation", () => {
  it("annonce la validation et propose « Annuler »", () => {
    const undo = vi.fn(async () => {});
    expect(announceRpeValidation({ validation_source: "rpe" }, undo)).toBe(true);
    const options = vi.mocked(toast.success).mock.calls[0][1] as unknown as { action: { label: string; onClick: () => void } };
    expect(options.action.label).toBe("Annuler");
    options.action.onClick();
    expect(undo).toHaveBeenCalledOnce();
  });

  it("se tait quand le RPE n'a rien validé", () => {
    vi.mocked(toast.success).mockClear();
    expect(announceRpeValidation({ validation_source: "athlete" }, async () => {})).toBe(false);
    expect(announceRpeValidation(null, async () => {})).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
  });
});
