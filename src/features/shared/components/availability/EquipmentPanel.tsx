import { useState } from "react";
import { useEquipment, useSaveEquipment } from "@/features/shared/hooks/useEquipment";
import { EQUIPMENT, OTHER_EQUIPMENT, type EquipmentRow } from "@/lib/equipment";
import { cn } from "@/lib/utils";
import { ChoiceChip } from "./ChoiceChip";

/** « Mon matériel » : oui / non par équipement ; un second appui revient à « non renseigné ». */
export function EquipmentPanel({ athleteId }: { athleteId: string }) {
  const { data, isError } = useEquipment(athleteId);
  const save = useSaveEquipment(athleteId);

  if (isError && !data) return <p className="m-0 text-[13px] text-agon-alerte">Matériel non chargé.</p>;
  if (!data) return <div aria-hidden className="h-[336px] rounded-[14px] bg-agon-s1" />;

  const by = new Map(data.map((r) => [r.item, r]));
  return (
    <div className="overflow-hidden rounded-[14px] border border-agon-brd bg-agon-s1">
      {EQUIPMENT.map(({ key, label }, i) => {
        const value = by.get(key)?.has_access;
        const pick = (has_access: boolean) =>
          save.mutate({ item: key, row: value === has_access ? null : { has_access, note: null } });
        return (
          <div key={key} className={cn("flex items-center gap-2 px-4 py-1.5", i > 0 && "border-t border-agon-brd")}>
            <span className="min-w-0 flex-1 text-[14px] text-agon-tx">{label}</span>
            <ChoiceChip on={value === true} label={`${label} : oui`} onClick={() => pick(true)}>Oui</ChoiceChip>
            <ChoiceChip on={value === false} tone="alerte" label={`${label} : non`} onClick={() => pick(false)}>Non</ChoiceChip>
          </div>
        );
      })}
      <OtherField
        row={by.get(OTHER_EQUIPMENT)}
        onSave={(note) => save.mutate({ item: OTHER_EQUIPMENT, row: note ? { has_access: true, note } : null })}
      />
    </div>
  );
}

function OtherField({ row, onSave }: { row: EquipmentRow | undefined; onSave: (note: string) => void }) {
  const [text, setText] = useState(row?.note ?? "");
  return (
    <label className="block border-t border-agon-brd px-4 py-3">
      <span className="mb-1.5 block text-[12px] text-agon-tx3">Autre matériel, ou une précision</span>
      <input
        value={text}
        maxLength={300}
        placeholder="Sled seulement le samedi, gilet lesté 10 kg…"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { if (text.trim() !== (row?.note ?? "")) onSave(text.trim()); }}
        className="box-border h-11 w-full rounded-[10px] border border-agon-brd bg-agon-s2 px-3 font-[inherit] text-[16px] text-agon-tx outline-none focus:border-agon-accent md:text-[14px]"
      />
    </label>
  );
}
