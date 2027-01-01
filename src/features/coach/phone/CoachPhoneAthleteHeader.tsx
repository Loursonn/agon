import { useMemo } from "react";
import { NavLink, useNavigate, useParams, useLocation, useSearchParams } from "react-router-dom";
import { C } from "@/lib/theme";
import { ROUGE } from "@/lib/peps";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useAthleteCycles, useCycleWeeks } from "@/features/coach/components/programmation/hooks/useProgramCycles";
import { useUpcomingCompetition } from "@/features/shared/hooks/useUpcomingCompetition";
import { useWellnessLight } from "@/features/shared/hooks/useWellnessLight";
import { localIsoDay } from "@shared/domain/dates";
import { subViewsOf, visibleAthleteTabs } from "@/lib/coachAthleteTabs";
import { useSelectedAthlete } from "@/features/coach/context/SelectedAthleteContext";
import type { CycleLite, CycleWeek } from "@/api/program";
import { AthleteNextAppointment } from "@/features/coach/components/appointments/NextAppointment";
import { Avatar, Chevron, DISPLAY, Dot, MONO, Tag, lightColor, shortDate } from "./phoneUi";


/** Cycle qui couvre `day` (sinon le plus récent) et rang de la semaine (1…n, null hors cycle). */
export function useCurrentCycle(athleteId: string | undefined, day: string = localIsoDay()) {
  const { data: cycles = [], isLoading } = useAthleteCycles(athleteId);
  const cycle: CycleLite | null = useMemo(
    () => cycles.find((c) => c.start_date <= day && day <= c.end_date) ?? (cycles.length ? cycles[cycles.length - 1] : null),
    [cycles, day],
  );
  const { data: weeks = [] } = useCycleWeeks(cycle?.id);
  const weekIndex = useMemo(() => {
    const i = weeks.findIndex((w: CycleWeek) => w.start_date <= day && day <= w.end_date);
    return i >= 0 ? i + 1 : null;
  }, [weeks, day]);
  return { cycles, cycle, weeks, weekIndex, isLoading };
}

/**
 * En-tête d'une fiche athlète sur téléphone (planches CoachPhonePlanning,
 * Retours, Wellness…) : retour, date, nom, cycle « S1 / 5 », J-x de la
 * prochaine compétition, feu du matin, onglets défilants.
 */
export default function CoachPhoneAthleteHeader() {
  const navigate = useNavigate();
  const { athleteId = "" } = useParams<{ athleteId: string }>();
  const { athleteProfile } = useAthleteContext();
  const name = athleteProfile?.full_name ?? "Athlète";
  const { cycle, weeks, weekIndex } = useCurrentCycle(athleteId);
  const { data: compet } = useUpcomingCompetition(athleteId);
  const light = useWellnessLight(athleteId);
  const feu = lightColor(light.data?.light);
  const { selectedAthlete } = useSelectedAthlete();
  const tabList = visibleAthleteTabs(selectedAthlete?.is_hyrox_athlete);

  // « Modifier une séance » a son propre en-tête (plein écran).
  const { pathname } = useLocation();
  const [search] = useSearchParams();
  if (pathname.endsWith("/programmation") && search.has("edit")) return null;

  const cycleLine = cycle
    ? `${cycle.name}${weekIndex ? ` · S${weekIndex} / ${weeks.length}` : ""}`
    : null;
  // Séance de montre (planches SeanceCoachTel, HyroxCoachTel) : en-tête compact,
  // retour au planning, onglet Planning actif.
  const seance = pathname.includes("/seance/");
  // Sous-vues de Suivi et Profil (?view=), comme à l'ordinateur.
  const tabSeg = pathname.split("/")[4] ?? "";
  const subViews = subViewsOf(tabSeg, selectedAthlete?.is_hyrox_athlete);
  const activeView = search.get("view") ?? subViews[0]?.key;
  const subNav = subViews.length > 0 && (
    <nav aria-label="Sous-onglets" style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none", margin: "0 -20px", padding: "10px 20px 12px" }}>
      {subViews.map((v) => {
        const on = v.key === activeView;
        return (
          <button
            key={v.key}
            type="button"
            aria-pressed={on}
            ref={on ? (el) => el?.scrollIntoView({ block: "nearest", inline: "nearest" }) : undefined}
            onClick={() => navigate(`/coach/athletes/${athleteId}/${tabSeg}?view=${v.key}`)}
            style={{
              flex: "none", whiteSpace: "nowrap", height: 30, padding: "0 12px", borderRadius: 999, fontSize: 12.5, cursor: "pointer",
              border: `1px solid ${on ? C.tx3 : C.brd}`, background: on ? C.s2 : "transparent", color: on ? C.tx : C.tx3, fontWeight: on ? 500 : 400,
            }}
          >
            {v.short ?? v.label}
          </button>
        );
      })}
    </nav>
  );
  const tabs = (
    <nav aria-label="Onglets de l’athlète" style={{ display: "flex", fontSize: 13.5, overflowX: "auto", scrollbarWidth: "none", margin: "0 -20px", padding: "0 20px" }}>
      {tabList.map((t) => (
        <NavLink
          key={t.key}
          to={`/coach/athletes/${athleteId}/${t.key}`}
          style={({ isActive }) => {
            const on = isActive || (seance && t.key === "planning");
            return {
              padding: "9px 0", marginRight: 18, whiteSpace: "nowrap", textDecoration: "none", flex: "none",
              color: on ? C.tx : C.tx3, borderBottom: `2px solid ${on ? C.ac : "transparent"}`, fontWeight: on ? 500 : 400,
            };
          }}
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  );

  if (seance) {
    return (
      <header style={{ padding: "14px 20px 0", display: "flex", flexDirection: "column", gap: 12, borderBottom: `1px solid ${C.brd}`, background: C.bg }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button type="button" aria-label="Retour au planning" onClick={() => navigate(`/coach/athletes/${athleteId}/planning`)} style={{ background: "none", border: "none", padding: 4, margin: -4, cursor: "pointer", display: "flex" }}>
            <Chevron dir="left" color={C.tx2} size={20} />
          </button>
          <Avatar name={name} size={34} gold />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...DISPLAY, fontSize: 16, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
            {cycleLine && <div style={{ ...MONO, fontSize: 10.5, color: C.tx2, textTransform: "uppercase", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{cycleLine}</div>}
          </div>
          <span title={light.data ? light.data.sentence : "Feu du matin : pas de donnée"} style={{ display: "flex" }}>
            <Dot color={feu} size={10} />
          </span>
        </div>
        {tabs}
      </header>
    );
  }


  return (
    <header style={{ padding: "18px 20px 0", display: "flex", flexDirection: "column", gap: 14, borderBottom: `1px solid ${C.brd}`, background: C.bg }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 28 }}>
        <button type="button" aria-label="Retour aux athlètes" onClick={() => navigate("/coach/athletes")} style={{ background: "none", border: "none", padding: 4, margin: -4, cursor: "pointer", display: "flex" }}>
          <Chevron dir="left" color={C.tx2} size={20} />
        </button>
        <span style={{ ...MONO, fontSize: 11, color: C.tx3 }}>{shortDate(localIsoDay())}</span>
        <button type="button" aria-label="Paramètres de l’athlète" onClick={() => navigate(`/coach/athletes/${athleteId}/dossier`)} style={{ background: "none", border: "none", padding: 4, margin: -4, cursor: "pointer", display: "flex" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.tx2} strokeWidth="1.5" strokeLinecap="square"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
        </button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Avatar name={name} size={46} gold />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ ...DISPLAY, fontSize: 20, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, whiteSpace: "nowrap", minWidth: 0 }}>
            {cycleLine && <span style={{ ...MONO, fontSize: 11, color: C.tx2, textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis" }}>{cycleLine}</span>}
            {compet && (
              <Tag color={compet.priority === "A" ? ROUGE : C.o} filled>{compet.daysUntil === 0 ? "Jour J" : `J-${compet.daysUntil}`}</Tag>
            )}
          </div>
        </div>
        <span title={light.data ? light.data.sentence : "Feu du matin : pas de donnée"} style={{ display: "flex" }}>
          <Dot color={feu} size={12} />
        </span>
      </div>
      <AthleteNextAppointment athleteId={athleteId} athleteName={name.split(" ")[0]} />
      {tabs}
      {subNav}
    </header>
  );
}
