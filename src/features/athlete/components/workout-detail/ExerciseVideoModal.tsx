import { type ReactNode, type SyntheticEvent, useRef } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { youtubeEmbedUrl } from "@shared/domain/youtube";

// Ouverte par-dessus un tiroir, la fenêtre reste son enfant React : sans ça, un
// glissement du doigt ici ferait aussi glisser le tiroir. Radix ne voit donc
// plus l'appui sur le fond : c'est le clic sur le fond qui ferme.
const stop = (e: SyntheticEvent) => e.stopPropagation();

/**
 * Fenêtre centrée d'un exercice : son nom et sa vidéo de démo. Utilisée pendant
 * la séance (vidéo seule) et dans l'aperçu avant de démarrer, qui y ajoute la
 * prescription (`children`) et la navigation (`footer`).
 *
 * Le lecteur n'existe que fenêtre ouverte, et change d'instance avec
 * `playerKey` : la vidéo s'arrête à la fermeture et au changement d'exercice.
 */
export function ExerciseVideoModal({ name, youtubeId, playerKey, children, footer, onClose }: {
  name: string;
  /** Absent : aucun cadre vidéo. */
  youtubeId?: string | null;
  playerKey?: string;
  children?: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
}) {
  const opener = useRef(document.activeElement);
  // Un glissement commencé dans la fiche et fini sur le fond ne ferme pas.
  const pressedBackdrop = useRef(false);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogPortal>
        <DialogOverlay
          className="z-[400] flex items-center justify-center bg-black/[0.88] p-4 data-[state=open]:animate-none"
          onPointerDown={(e) => { stop(e); pressedBackdrop.current = e.target === e.currentTarget; }}
          onClick={(e) => { if (pressedBackdrop.current && e.target === e.currentTarget) onClose(); }}
          onPointerMove={stop}
          onPointerUp={stop}
        >
          <DialogPrimitive.Content
            aria-describedby={undefined}
            onCloseAutoFocus={(e) => {
              // Retour sur la ligne d'où l'on vient, sans bouger la liste.
              e.preventDefault();
              if (opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
            }}
            // Avec navigation : hauteur fixe, sinon « Suivant » se déplace sous
            // le doigt d'un exercice à l'autre.
            className={cn(
              "flex max-h-full w-full max-w-[460px] flex-col overflow-hidden rounded-[6px] border border-agon-brd bg-agon-s1 outline-none",
              footer && "h-[600px]",
            )}
          >
            <div className="flex shrink-0 items-center gap-2.5 py-1.5 pl-3.5 pr-1.5">
              <DialogTitle className="min-w-0 flex-1 truncate text-[14px] font-extrabold leading-normal tracking-normal text-agon-tx">
                {name}
              </DialogTitle>
              <DialogClose
                aria-label="Fermer"
                className="group flex size-11 shrink-0 cursor-pointer items-center justify-center border-none bg-transparent p-0 font-[inherit]"
              >
                <span aria-hidden className="flex size-7 items-center justify-center rounded-[7px] border border-agon-brd-l text-[16px] text-agon-tx3">×</span>
              </DialogClose>
            </div>
            {youtubeId && (
              <div className="aspect-video w-full shrink-0 bg-black">
                <iframe
                  key={playerKey ?? youtubeId}
                  src={youtubeEmbedUrl(youtubeId)}
                  className="size-full border-none"
                  allow="accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture"
                  allowFullScreen
                  title={name}
                />
              </div>
            )}
            {children}
            {footer}
          </DialogPrimitive.Content>
        </DialogOverlay>
      </DialogPortal>
    </Dialog>
  );
}
