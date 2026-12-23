import type { CreateEnergySessionInput, EnergySessionRow, EnergyStep } from "@/types/energy";
import type { ClassiqueItem, SessionBlock } from "@/types/specific";
import { genId } from "./treeUtils";

/**
 * « Ajuster les tours » depuis l'aperçu du Planning (décision d'Hugo, 10/12) :
 * on retouche les blocs sans ouvrir l'éditeur complet. Tout le reste de la
 * séance (nom, fiches, schéma, images…) repart tel quel.
 */

export type QuickEditPayload = Omit<CreateEnergySessionInput, "athlete_id" | "parent_session_id">;

/** Séance HYROX / spécifique en blocs (classique + WOD), sinon intervalles (WOD). */
export function quickEditMode(s: Pick<EnergySessionRow, "format" | "session_kind" | "classique_structure">): "classique" | "wod" {
  return s.session_kind === "specifique" && s.format === "classique" && !!s.classique_structure?.blocks?.length ? "classique" : "wod";
}

/** La séance telle qu'enregistrée, avec les seuls blocs modifiés. */
export function payloadFromSession(
  s: EnergySessionRow,
  patch: { intervals?: EnergyStep[]; blocks?: SessionBlock[] },
): QuickEditPayload {
  return {
    name: s.name,
    session_kind: s.session_kind,
    custom_kind: s.custom_kind ?? null,
    modality: s.modality ?? null,
    notes: s.notes ?? null,
    success_criterion: s.success_criterion ?? null,
    structure_type: s.structure_type,
    intervals: patch.intervals ?? s.intervals ?? [],
    schema: s.schema ?? null,
    images: s.images ?? null,
    fiches: s.fiches ?? null,
    sport_id: s.sport_id ?? null,
    quality_id: s.quality_id ?? null,
    format: s.format ?? "wod",
    classique_structure: patch.blocks ? { blocks: patch.blocks } : s.classique_structure ?? null,
    created_by: s.created_by ?? null,
  };
}

const mapItems = (blocks: readonly SessionBlock[], blockId: string, f: (items: ClassiqueItem[]) => ClassiqueItem[]): SessionBlock[] =>
  blocks.map((b) => (b.id === blockId && b.kind !== "wod" ? { ...b, items: f(b.items) } : b));

export function patchItem(blocks: readonly SessionBlock[], blockId: string, itemId: string, patch: Partial<Pick<ClassiqueItem, "prescription" | "rest">>): SessionBlock[] {
  return mapItems(blocks, blockId, (items) => items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)));
}

/** Copie juste en dessous, nouvel identifiant (une station de plus). */
export function duplicateItem(blocks: readonly SessionBlock[], blockId: string, itemId: string, newId: string = genId()): SessionBlock[] {
  return mapItems(blocks, blockId, (items) => items.flatMap((it) => (it.id === itemId ? [it, { ...it, id: newId }] : [it])));
}

export function removeItem(blocks: readonly SessionBlock[], blockId: string, itemId: string): SessionBlock[] {
  return mapItems(blocks, blockId, (items) => items.filter((it) => it.id !== itemId));
}

/** Monte (−1) ou descend (+1) une station dans son bloc. */
export function moveItem(blocks: readonly SessionBlock[], blockId: string, itemId: string, dir: -1 | 1): SessionBlock[] {
  return mapItems(blocks, blockId, (items) => {
    const i = items.findIndex((it) => it.id === itemId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= items.length) return items;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
}

export function setWodSteps(blocks: readonly SessionBlock[], blockId: string, steps: EnergyStep[]): SessionBlock[] {
  return blocks.map((b) => (b.id === blockId && b.kind === "wod" ? { ...b, steps } : b));
}
