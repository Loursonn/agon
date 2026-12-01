import { useState } from "react";
import { C } from "@/lib/theme";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import TodayPage from "@/features/athlete/pages/TodayPage";
import ProgramPage from "@/features/athlete/pages/ProgramPage";
import ProfilPage from "@/features/athlete/pages/ProfilPage";
import ProgresPage from "@/features/athlete/pages/ProgresPage";
import AlimPage from "@/features/athlete/pages/AlimPage";
import { FicheViewerHost } from "@/features/shared/components/fiches/FicheViewerHost";
import { showNutritionTab } from "@/lib/athleteTabs";
import { useIsDesktop } from "@/hooks/useIsDesktop";

const BASE_TABS = [
  { key: "today",   label: "Aujourd'hui" },
  { key: "program", label: "Programme"   },
  { key: "progres", label: "Progrès"     },
] as const;

const NUTRITION_TAB = { key: "alim" as const, label: "Nutrition" };
const PROFIL_TAB = { key: "profil" as const, label: "Profil" };

export default function AthleteViewPage() {
  const { athleteId, nutritionStrategy, nutritionLog } = useAthleteContext();
  const INNER_TABS = [...BASE_TABS, ...(showNutritionTab(nutritionStrategy, nutritionLog) ? [NUTRITION_TAB] : []), PROFIL_TAB];
  const [tab, setTab] = useState<string>("today");
  // Les pages athlète choisissent leur mise en page selon l'écran (`lg:`,
  // useIsDesktop), pas selon ce cadre : sur ordinateur elles se mettent en
  // colonnes. Un cadre de 480 px les écrasait (7 jours de 62 px, « Cette
  // semaine » écrit lettre par lettre). Sur ordinateur, l'aperçu prend donc
  // la largeur disponible, comme l'app de l'athlète sur ordinateur.
  const isDesktop = useIsDesktop();

  return (
    <div style={{ maxWidth: isDesktop ? 1200 : 480, margin: "0 auto" }}>
      {/* Preview banner */}
      <div style={{
        padding: "6px 16px", background: C.acS,
        borderBottom: "1px solid " + C.ac + "30",
        fontSize: 11, color: C.ac, textAlign: "center", fontWeight: 600,
      }}>
        Aperçu — vue de l'athlète (lecture seule)
      </div>

      {/* Inner tabs */}
      <div style={{ display: "flex", borderBottom: "1px solid " + C.brd, padding: "0 16px", overflowX: "auto" }}>
        {INNER_TABS.map((t) => {
          const active = t.key === tab;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{
                padding: "10px 16px", border: "none", background: "transparent",
                borderBottom: "2px solid " + (active ? C.ac : "transparent"),
                color: active ? C.ac : C.tx3,
                fontSize: 12, fontWeight: active ? 600 : 400,
                cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
                transition: "color 150ms, border-color 150ms",
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div style={{ padding: isDesktop ? "0 24px" : undefined }}>
        {tab === "today"   && <TodayPage />}
        {tab === "program" && <ProgramPage />}
        {tab === "progres" && <ProgresPage />}
        {tab === "alim"    && <AlimPage />}
        {tab === "profil"  && <ProfilPage />}
      </div>
      <FicheViewerHost athleteId={athleteId} viewOnly />
    </div>
  );
}
