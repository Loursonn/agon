import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import type { LifeEvent } from "@/types/planning";
import { LifeEventRow } from "./LifeEventRow";

/** Tous les événements de vie à venir (ceux d'après la semaine ne tiennent pas dans la bande). */
export function EventsSheet({ events, onDelete, onAdd, onClose }: {
  events: LifeEvent[];
  onDelete?: (id: string) => void;
  onAdd?: () => void;
  onClose: () => void;
}) {
  return (
    <Drawer open onOpenChange={(v) => !v && onClose()}>
      <DrawerContent aria-describedby={undefined} className="border-t-agon-brd bg-agon-s1 pb-8">
        <DrawerHeader className="px-5 pb-2 pt-4">
          <DrawerTitle className="text-[16px] font-semibold leading-none text-agon-tx">Mes événements</DrawerTitle>
        </DrawerHeader>
        <div className="flex max-h-[70vh] flex-col gap-2.5 overflow-y-auto px-5">
          {events.map((e) => <LifeEventRow key={e.id} event={e} onDelete={onDelete} />)}
          {onAdd && (
            <button type="button" onClick={onAdd} className="min-h-11 w-full cursor-pointer rounded-[10px] border border-dashed border-agon-brd-l bg-transparent font-[inherit] text-[14px] text-agon-tx2">
              + Ajouter un événement
            </button>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
