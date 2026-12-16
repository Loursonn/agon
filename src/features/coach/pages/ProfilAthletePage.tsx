/**
 * ProfilAthletePage — onglet « Profil » de la fiche athlète (route `profil`).
 * Forme C validée le 13/12 (chantier ergo 3). Sous-vues (?view=) :
 *   - athlete     : identité, corps, nutrition, réglages repliés
 *   - performance : sommaire à gauche (?s=) Cardio · Force · Puissance · Tests · Mes métriques
 * Le dossier (fiches, staff, historiques) est un onglet à part depuis le 16/12
 * (DossierAthletePage) : ses anciennes adresses ici y sont redirigées.
 */
import { lazy, Suspense } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useIsPhone } from "@/hooks/useIsPhone";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { C, alpha } from "@/lib/theme";
import {
  profilView, oldProfilTarget, oldProfilDossierTarget, perfSection, PERF_SECTIONS,
} from "@/lib/coachAthleteTabs";
import ProfilSportifPage from "./ProfilSportifPage";
import { ProfilGeneralTab } from "@/features/coach/components/donnees/ProfilGeneralTab";

const TestPage = lazy(() => import("./TestPage"));
const CoachPhoneTests = lazy(() => import("../phone/CoachPhoneTests"));

/** Boutons en pastilles (même style que les sous-vues HYROX). */
function Pills({ items, value, onChange }: { items: readonly { key: string; label: string }[]; value: string; onChange: (k: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5 px-4 pt-4 md:px-6">
      {items.map((x) => {
        const on = x.key === value;
        return (
          <button key={x.key} type="button" onClick={() => onChange(x.key)} aria-current={on ? "page" : undefined}
            className="cursor-pointer rounded-full border px-3 py-1 text-[12.5px]"
            style={{ borderColor: on ? C.ac : C.brd, color: on ? C.ac : C.tx2, background: on ? alpha(C.ac, 0.08) : "transparent" }}>
            {x.label}
          </button>
        );
      })}
    </div>
  );
}

export default function ProfilAthletePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const isPhone = useIsPhone();
  const isDesktop = useIsDesktop();
  const raw = searchParams.get("view");

  // Ancienne adresse du dossier → onglet Dossier.
  const dossier = oldProfilDossierTarget(raw, searchParams.get("s"));
  if (dossier) {
    const p = new URLSearchParams(searchParams);
    p.delete("s");
    if (dossier === "fiches") p.delete("view"); else p.set("view", dossier);
    const q = p.toString();
    return <Navigate replace to={{ pathname: "../dossier", search: q ? "?" + q : "" }} relative="path" />;
  }

  // Ancienne adresse → nouvel onglet (la barre du haut lit ?view).
  const old = oldProfilTarget(raw);
  if (old && raw !== old.view) {
    const p = new URLSearchParams(searchParams);
    p.set("view", old.view);
    if (old.s) p.set("s", old.s); else p.delete("s");
    return <Navigate replace to={{ search: "?" + p.toString() }} />;
  }

  const view = profilView(raw);
  const setS = (s: string) => {
    const p = new URLSearchParams(searchParams);
    p.set("view", view);
    p.set("s", s);
    setSearchParams(p, { replace: true });
  };

  if (view === "performance") {
    const s = perfSection(searchParams.get("s"));
    const body = s === "tests"
      ? (isPhone ? <CoachPhoneTests /> : <TestPage embedded />)
      : <ProfilSportifPage section={s} />;
    if (!isDesktop) return (
      <Suspense fallback={null}>
        <Pills items={PERF_SECTIONS} value={s} onChange={setS} />
        <div className={s === "tests" && isPhone ? "" : "px-4 pb-[60px] pt-5"}>{body}</div>
      </Suspense>
    );
    return (
      <div className="px-6 pb-[60px] pt-6" style={{ display: "grid", gridTemplateColumns: "220px minmax(0, 1fr)", gap: 28, alignItems: "start" }}>
        <nav aria-label="Sections de performance" style={{ display: "flex", flexDirection: "column", gap: 4, position: "sticky", top: 24 }}>
          {PERF_SECTIONS.map((x) => {
            const on = x.key === s;
            return (
              <button key={x.key} type="button" onClick={() => setS(x.key)} aria-current={on ? "page" : undefined}
                style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 14px", borderRadius: 10, border: "none", cursor: "pointer", fontFamily: "inherit",
                  background: on ? alpha(C.ac, 0.12) : "transparent", boxShadow: on ? `inset 2px 0 ${C.ac}` : "none" }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 500, color: on ? C.ac : C.tx }}>{x.label}</span>
                <span style={{ display: "block", fontSize: 12, color: C.tx3, marginTop: 2 }}>{x.sub}</span>
              </button>
            );
          })}
        </nav>
        <div className="min-w-0"><Suspense fallback={null}>{body}</Suspense></div>
      </div>
    );
  }

  // Athlète : identité, corps (biométrie, morpho, articulaire), nutrition, réglages repliés.
  return (
    <div className="px-4 pb-[60px] pt-5 md:px-6">
      <ProfilGeneralTab corps={<ProfilSportifPage section="corps" />} />
    </div>
  );
}
