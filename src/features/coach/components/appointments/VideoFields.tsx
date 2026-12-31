import type { VideoMode } from "@/api/appointments";
import { Input } from "@/ui/Input";
import { Choice, Field, videoModes } from "./fields";
import type { VideoChoice } from "./useVideoChoice";

/** Meet, lien collé ou téléphone. `pending` : le lien Meet n'existe pas encore. */
export function VideoFields({ v, pending }: { v: VideoChoice; pending: boolean }) {
  return (
    <>
      <Field label="Appel">
        <Choice<VideoMode> label="Appel" value={v.mode} onChange={v.setMode} options={videoModes(v.canMeet)} />
        {v.mode === "meet" && pending && <span className="text-[12px] text-agon-tx3">Google crée le lien, il s'ajoute tout seul au rendez-vous.</span>}
      </Field>
      {v.mode === "lien" && (
        <Field label="Lien de la visio">
          <Input aria-label="Lien de la visio" inputMode="url" value={v.url} invalid={v.badUrl} placeholder="https://meet.google.com/…" onChange={(e) => v.setUrl(e.target.value)} />
          {v.badUrl ? <span className="text-[12px] text-agon-erreur">Ce lien n'est pas valide. Il doit commencer par https://</span>
            : v.url.trim() === "" && <span className="text-[12px] text-agon-tx3">Vide pour l'instant : tu pourras l'ajouter plus tard.</span>}
        </Field>
      )}
    </>
  );
}
