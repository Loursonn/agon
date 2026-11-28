/**
 * Masquer / réafficher une séance énergétique ou spécifique de la bibliothèque.
 * Une séance masquée quitte les listes et les sélecteurs ; les séances déjà
 * programmées chez les athlètes ne changent pas (voir useHideEnergySession).
 */
import { Eye, EyeOff } from "lucide-react";
import { useHideEnergySession } from "@/features/shared/hooks/useEnergySessions";

/** Icône œil. Bloque la propagation (utilisable dans une ligne cliquable). */
export function HideEnergySessionButton({ sessionId, sessionName, hidden }: {
  sessionId: string;
  sessionName: string;
  /** La séance est déjà masquée : le bouton la réaffiche. */
  hidden?: boolean;
}) {
  const mutation = useHideEnergySession();
  const label = hidden ? "Réafficher" : "Masquer";
  return (
    <button
      onClick={(e) => { e.stopPropagation(); mutation.mutate({ id: sessionId, hidden: !hidden }); }}
      disabled={mutation.isPending}
      title={label}
      aria-label={`${label} ${sessionName}`}
      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded border border-agon-brd-l bg-transparent text-agon-tx3 hover:text-agon-tx disabled:opacity-50"
    >
      {hidden ? <Eye size={12} /> : <EyeOff size={12} />}
    </button>
  );
}

/** Bascule « Masquées (n) » d'une liste de séances. */
export function HiddenToggle({ active, count, onChange }: {
  active: boolean;
  count: number;
  onChange: (active: boolean) => void;
}) {
  if (!active && count === 0) return null;
  return (
    <button
      onClick={() => onChange(!active)}
      aria-pressed={active}
      className={
        "inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-[5px] text-[12px] " +
        (active
          ? "border-agon-accent bg-agon-accent/[0.14] font-semibold text-agon-accent"
          : "border-agon-brd-l bg-transparent text-agon-tx3 hover:text-agon-tx")
      }
    >
      <EyeOff size={12} />
      {active ? "Retour aux séances" : `Masquées (${count})`}
    </button>
  );
}
