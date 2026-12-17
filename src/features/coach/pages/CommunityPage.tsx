import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useAppUpdates } from "@/features/shared/hooks/useAppUpdates";
import { C } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { DISPLAY, KICK } from "@/features/shared/components/ordi/OrdiUi";
import CoachUpdatesPage from "./CoachUpdatesPage";
import AthleteFeedbackPage from "./AthleteFeedbackPage";
import CoachesListPage from "./CoachesListPage";

type CommuTab = "nouveautes" | "avis" | "coachs";

/** Communauté : ce qui vient des autres (l'équipe Agon, les athlètes, les coachs). Même en-tête que la Banque. */
export default function CommunityPage() {
  const { user, profile } = useAuth();
  const unseen = useAppUpdates(user?.id).unseen.length;
  const [searchParams, setSearchParams] = useSearchParams();
  const certified = !!profile?.is_certified_coach;

  const tabs: { key: CommuTab; label: string; show: boolean }[] = [
    { key: "nouveautes", label: "Nouveautés",    show: true },
    { key: "avis",       label: "Avis athlètes", show: certified || !!profile?.is_admin },
    { key: "coachs",     label: "Coachs",        show: certified },
  ];
  const visible = tabs.filter(t => t.show);
  const param = searchParams.get("tab");
  const active = visible.find(t => t.key === param) ?? visible[0];

  return (
    <div className="pb-[60px]">
      <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "36px 40px 20px" }}>
        <span style={{ ...KICK, color: C.ac }}>Communauté</span>
        <h1 style={{ ...DISPLAY, fontSize: 32, fontWeight: 300, lineHeight: 1.1, letterSpacing: "0.06em", textTransform: "uppercase", color: C.tx, margin: 0 }}>
          {active.label}
        </h1>
      </div>

      <div className="mx-6 flex gap-0 border-b border-agon-brd">
        {visible.map(({ key, label }) => {
          const on = active.key === key;
          return (
            <button
              key={key}
              onClick={() => setSearchParams({ tab: key }, { replace: true })}
              className={cn(
                "flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap bg-transparent px-4 text-[13px]",
                on ? "font-medium text-agon-accent shadow-[inset_0_-2px_0_var(--agon-accent)]" : "font-normal text-agon-tx2",
              )}
            >
              {label}
              {key === "nouveautes" && unseen > 0 && (
                <span className="agon-mono inline-flex items-center justify-center rounded-full bg-agon-accent px-[7px] py-[2px] text-[10px] font-medium text-agon-ink">{unseen}</span>
              )}
            </button>
          );
        })}
      </div>

      {active.key === "nouveautes" && <CoachUpdatesPage embedded />}
      {active.key === "avis"       && <AthleteFeedbackPage embedded />}
      {active.key === "coachs"     && <CoachesListPage embedded />}
    </div>
  );
}
