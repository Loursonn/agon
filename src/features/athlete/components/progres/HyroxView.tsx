import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useHyroxFlag } from "@/features/shared/hooks/hyrox/useHyroxFlag";
import RacesView from "@/features/coach/components/hyrox/RacesView";
import HyroxSeasonView from "@/features/athlete/components/hyrox/HyroxSeasonView";
import { Segment } from "./Segment";
import AthleteTestsView from "@/features/coach/components/hyrox/tests/AthleteTestsView";

// Décision d'Hugo (15/11/2026) : trois vues ; stations, runs et radar sont fondus dans « Ma saison ».
const TABS = [
  { key: "saison", label: "Ma saison" },
  { key: "courses", label: "Courses" },
  { key: "tests", label: "Tests" },
] as const;

type TabKey = typeof TABS[number]["key"];

/** Progrès › HYROX : ses trois vues, sous le choix segmenté. */
export default function HyroxView({ header }: { header: ReactNode }) {
  const { athleteId } = useAthleteContext();
  const { enabled } = useHyroxFlag(athleteId);
  const [params, setParams] = useSearchParams();
  // Une course ouverte par lien direct (?race=) s'affiche dans l'onglet Courses.
  const [tab, setTab] = useState<TabKey>(params.get("race") ? "courses" : "saison");
  const openRace = (id: string) => {
    setParams((p) => { const next = new URLSearchParams(p); next.set("race", id); return next; });
    setTab("courses");
  };

  // Quitter Courses referme la course ouverte (elle vit dans l'adresse).
  const changeTab = (k: TabKey) => {
    setTab(k);
    if (params.has("race")) setParams((p) => { const next = new URLSearchParams(p); next.delete("race"); return next; }, { replace: true });
  };

  if (!enabled) {
    return (
      <>
      {header}
      <div className="p-10 text-center">
        <div className="mb-agon-sm text-agon-lg font-bold text-agon-tx">Le suivi HYROX n'est pas activé</div>
        <div className="text-agon-base text-agon-tx3">Demandez à votre coach d'activer le suivi HYROX depuis votre profil.</div>
      </div>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="px-5 pb-10 pt-5">
        <Segment label="Vue HYROX" items={TABS} value={tab} onChange={changeTab} className="mb-5" />
        {tab === "saison" && <HyroxSeasonView onOpenRace={openRace} />}
        {tab === "courses" && <RacesView />}
        {tab === "tests" && <AthleteTestsView />}
      </div>
    </>
  );
}
