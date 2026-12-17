import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useHyroxFlag } from "@/features/shared/hooks/hyrox/useHyroxFlag";
import { C } from "@/lib/theme";
import RacesView from "../components/hyrox/RacesView";
import StationsView from "../components/hyrox/StationsView";
import RunsView from "../components/hyrox/RunsView";
import HyroxRadarView from "../components/hyrox/HyroxRadarView";
import RacePlanView from "../components/hyrox/RacePlanView";
import TestsView from "../components/hyrox/tests/TestsView";

const HYROX_VIEWS = [
  { key: "courses", label: "Courses" },
  { key: "stations", label: "Stations" },
  { key: "runs", label: "Runs" },
  { key: "radar", label: "Radar" },
  { key: "tests", label: "Tests" },
  { key: "plan", label: "Objectif" },
] as const;

/**
 * HYROX de la fiche athlète. Depuis le chantier ergo 1 (13/12), c'est une
 * sous-vue de Suivi (`suivi?view=hyrox&hyrox=<vue>`) ; l'ancienne route
 * `hyrox?view=<vue>` y redirige.
 */
export default function HyroxPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = embedded ? searchParams.get("hyrox") : searchParams.get("view");
  const view = raw ?? "courses";
  const { athleteId } = useAthleteContext();
  const { enabled } = useHyroxFlag(athleteId);
  const { pathname } = useLocation();

  // Ancienne route `hyrox` : on passe dans Suivi › HYROX en gardant la vue.
  if (!embedded) {
    const next = new URLSearchParams(searchParams);
    next.delete("view");
    next.set("view", "hyrox");
    next.set("hyrox", raw === "bilan" ? "courses" : view);
    if (raw === "bilan") next.set("evolution", "1");
    return <Navigate to={`${pathname.replace(/\/hyrox$/, "/suivi")}?${next.toString()}`} replace />;
  }
  // « Bilan » est devenu la page Évolution de l'onglet Courses (anciens liens).
  if (view === "bilan") {
    const next = new URLSearchParams(searchParams);
    next.set("hyrox", "courses");
    next.set("evolution", "1");
    return <Navigate to={`${pathname}?${next.toString()}`} replace />;
  }

  if (!enabled) {
    return (
      <div style={{ padding: 40, textAlign: "center" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: C.tx, marginBottom: 8 }}>
          Le suivi HYROX n'est pas activé pour cet athlète
        </div>
        <div style={{ fontSize: 13, color: C.tx3 }}>
          Activez-le depuis Profil Général pour accéder aux courses, stations, radar et tests.
        </div>
      </div>
    );
  }

  const pick = (key: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("hyrox", key);
    next.delete("evolution");
    setSearchParams(next);
  };

  return (
    <div style={{ padding: "0 16px 40px" }}>
      {/* Titre de page, comme Performance et Santé (17/12) */}
      <h1 className="agon-display m-0 text-[30px] font-medium tracking-[0.06em] text-agon-tx leading-[1.1] px-0 pt-4 md:px-1">Hyrox</h1>
      <div className="flex flex-wrap gap-1.5 px-0 pb-2 pt-3 md:px-2">
        {HYROX_VIEWS.map((v) => (
          <button key={v.key} type="button" onClick={() => pick(v.key)}
            className="cursor-pointer rounded-full border px-3 py-1 text-[12.5px]"
            style={view === v.key
              ? { borderColor: C.ac, color: C.ac, background: "transparent" }
              : { borderColor: C.brd, color: C.tx2, background: "transparent" }}>
            {v.label}
          </button>
        ))}
      </div>
      {view === "courses"  && <RacesView />}
      {view === "stations" && <StationsView />}
      {view === "runs"     && <RunsView />}
      {view === "radar"    && <HyroxRadarView />}
      {view === "tests"    && <TestsView />}
      {view === "plan"     && <RacePlanView />}
    </div>
  );
}
