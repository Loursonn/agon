import { useState } from "react"
import { toast } from "sonner"
import { ExternalLink } from "lucide-react"
import { Button } from "@/ui/Button"
import { Dialog } from "@/ui/Dialog"
import { Input } from "@/ui/Input"
import { parseYoutubeId, youtubeEmbedUrl, youtubeWatchUrl, type ExerciseVideo } from "@shared/domain/youtube"
import type { Exercice } from "./types"
import { useSetExerciseVideo } from "./hooks/useExerciseBankVideos"

interface Props {
  exercice: Exercice
  /** Vidéo affichée aujourd'hui (séance d'abord, sinon banque). */
  video: ExerciseVideo | null
  /** Le coach peut-il modifier la banque (certifié ou admin) ? */
  canEditBank: boolean
  onChange: (updated: Exercice) => void
  onClose: () => void
}

const LABEL = "mb-agon-xs block text-agon-xs text-agon-tx3"
const NOTE = "text-agon-xs text-agon-tx3"

/** Sans le champ `youtube_id` : l'exercice reprend la vidéo de la banque. */
function withoutOwnVideo(ex: Exercice): Exercice {
  const { youtube_id: _drop, ...rest } = ex
  return rest
}

/**
 * Vidéo de démo d'un exercice de séance : la voir, et la changer sur place.
 * Coach certifié (ou admin) : le lien part dans la banque, pour toutes les
 * séances. Sinon (ou exercice hors banque) : lien propre à cette séance.
 */
export function ExerciceVideoDialog({ exercice, video, canEditBank, onChange, onClose }: Props) {
  const [editing, setEditing] = useState(!video)
  const [input, setInput] = useState(video ? youtubeWatchUrl(video.youtubeId) : "")
  const setBankVideo = useSetExerciseVideo()

  const toBank = canEditBank && !!exercice.exercise_id
  const parsed = input.trim() ? parseYoutubeId(input) : null
  const invalid = input.trim() !== "" && !parsed
  const unchanged = !!parsed && parsed === video?.youtubeId
  const shown = editing && parsed ? parsed : video?.youtubeId

  async function save() {
    if (!parsed) return
    try {
      if (toBank) {
        await setBankVideo.mutateAsync({ exerciseId: exercice.exercise_id, youtubeId: parsed })
        // Un lien propre à la séance masquerait la nouvelle vidéo de la banque.
        if (exercice.youtube_id) onChange(withoutOwnVideo(exercice))
        toast.success("Vidéo enregistrée dans la banque d'exercices")
      } else {
        onChange({ ...exercice, youtube_id: parsed })
        toast.success("Vidéo enregistrée pour cette séance")
      }
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Modification de la vidéo impossible")
    }
  }

  function backToBank() {
    onChange(withoutOwnVideo(exercice))
    toast.success("La séance reprend la vidéo de la banque")
    onClose()
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => { if (!o) onClose() }}
      title={`Vidéo · ${exercice.exercise_name || "Exercice"}`}
      footer={
        editing ? (
          <>
            <Button variant="secondary" onClick={() => (video ? setEditing(false) : onClose())}>Annuler</Button>
            <Button onClick={save} disabled={!parsed || unchanged || setBankVideo.isPending}>
              {setBankVideo.isPending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>Fermer</Button>
            <Button onClick={() => setEditing(true)}>Modifier la vidéo</Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-agon-md">
        {shown ? (
          <div className="aspect-video w-full overflow-hidden rounded-md bg-black">
            <iframe
              key={shown}
              title={`Vidéo de démonstration : ${exercice.exercise_name}`}
              src={youtubeEmbedUrl(shown)}
              className="size-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <p className="text-agon-sm text-agon-tx2">Pas encore de vidéo pour cet exercice.</p>
        )}

        {video && !editing && (
          <div className="flex flex-wrap items-center justify-between gap-agon-sm">
            <span className={NOTE}>
              {video.source === "seance" ? "Lien propre à cette séance" : "Vidéo de la banque d'exercices"}
            </span>
            <a
              href={youtubeWatchUrl(video.youtubeId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-agon-xs font-semibold text-agon-accent hover:underline"
            >
              Ouvrir sur YouTube <ExternalLink size={11} />
            </a>
          </div>
        )}

        {editing && (
          <div>
            <label className={LABEL} htmlFor="exercice-video-url">Lien YouTube (vidéo, Short, live…)</label>
            <Input
              id="exercice-video-url"
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && parsed && !unchanged) void save() }}
              placeholder="https://youtube.com/watch?v=…"
            />
            {invalid && <p className="mt-agon-xs text-agon-xs text-agon-erreur">Lien YouTube non reconnu.</p>}
            <p className={NOTE + " mt-agon-xs"}>
              {toBank
                ? "Enregistrée dans la banque : la vidéo change pour toutes les séances qui utilisent cet exercice."
                : exercice.exercise_id
                  ? "Enregistrée pour cette séance seulement : seul un coach certifié modifie la banque d'exercices."
                  : "Enregistrée pour cette séance seulement : l'exercice n'est pas relié à la banque."}
            </p>
          </div>
        )}

        {video?.source === "seance" && !editing && (
          <button
            type="button"
            onClick={backToBank}
            className="self-start text-agon-xs font-semibold text-agon-tx3 underline-offset-4 hover:underline"
          >
            Retirer ce lien et reprendre la vidéo de la banque
          </button>
        )}
      </div>
    </Dialog>
  )
}
