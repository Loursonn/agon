import { ChevronRight } from "lucide-react";
import { C } from "@/lib/theme";
import type { WatchResult } from "@/lib/watchResult";

/** « Résultat de la montre » d'une séance rattachée : chiffres, attribution, accès au détail. */
export function WatchResultBlock({ result, onOpen }: { result: WatchResult; onOpen: () => void }) {
  return (
    <div style={{ background: C.s2, border: `1px solid ${C.brd}`, borderRadius: 8, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: C.ac }}>Résultat de la montre</span>
        <span style={{ fontSize: 11, color: C.tx3 }}>{result.attribution}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${result.figures.length}, minmax(0, 1fr))`, gap: 8 }}>
        {result.figures.map((f) => (
          <div key={f.label}>
            <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.3px", textTransform: "uppercase", color: C.tx3 }}>{f.label}</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: C.tx, marginTop: 2 }}>
              {f.value}{f.unit && <span style={{ fontSize: 10, fontWeight: 400, color: C.tx3 }}> {f.unit}</span>}
            </div>
          </div>
        ))}
      </div>
      {result.syncing && <div style={{ fontSize: 11, color: C.tx3 }}>Synchro en cours : le détail arrive avec le fichier de la montre.</div>}
      <button
        type="button"
        onClick={onOpen}
        style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: 0, color: C.ac, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
      >
        Voir le détail de la montre <ChevronRight size={14} />
      </button>
    </div>
  );
}
