import { useIsDesktop } from "@/hooks/useIsDesktop";
import { AthletePageHeader } from "@/features/athlete/components/AthletePageHeader";
import { useAthleteChrome } from "@/features/athlete/context/AthleteChromeContext";
import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useAuth } from "@/hooks/useAuth";
import { confirmLogout, logoutDevice } from "@/lib/offline/logoutDevice";
import { toast } from "sonner";
import { MedicalEntriesSection } from "@/features/shared/components/medical/MedicalEntriesSection";
import { PrivacySection } from "@/features/shared/components/PrivacySection";
import { CarriedSportsSetting } from "@/features/athlete/components/profile/CarriedSportsSetting";
import { NotificationsSetting } from "@/features/shared/components/notifications/NotificationsSetting";
import { AppFeedbackSection } from "@/features/athlete/components/profile/AppFeedbackSection";
import { BookingSection } from "@/features/athlete/components/profile/BookingSection";
import { CoachActions } from "@/features/athlete/components/profile/CoachActions";
import { SeenRetours } from "@/features/athlete/components/profile/SeenRetours";
import { SharedBilansLink } from "@/features/athlete/components/profile/SharedBilansLink";
import { useScrollToHash } from "@/features/athlete/hooks/useScrollToHash";
import { WeekTemplatePanel } from "@/features/shared/components/availability/WeekTemplatePanel";
import { EquipmentPanel } from "@/features/shared/components/availability/EquipmentPanel";
import { AthleteStaffPanel } from "@/features/staff/components/AthleteStaffPanel";
import { CoCoachPanel } from "@/features/shared/components/CoCoachPanel";
import type { ReactNode } from "react";
import { fmtDay } from "@shared/domain/dates";

function ageFromBirth(birth: string | null | undefined): number | null {
  if (!birth) return null;
  const b = new Date(birth);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--;
  return age;
}

// ── Styles ──────────────────────────────────────────────────────────────────

const inputClass = "box-border w-full rounded-[4px] border border-agon-brd bg-agon-s2 px-3 py-2 font-[inherit] text-[13px] text-agon-tx [outline:none]";
const labelClass = "mb-1 block text-[10px] font-bold uppercase tracking-[0.4px] text-agon-tx3";
const btnBase = "cursor-pointer rounded-[4px] px-5 py-2.5 font-[inherit] text-[13px] font-bold";
function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="m-0 mb-3 text-[16px] font-semibold text-agon-tx">{children}</h2>;
}
/** Petit intitulé mono (sans couleur : text-agon-tx3 ou text-agon-tx2 selon l'endroit). */
const KICKER = "agon-mono whitespace-nowrap text-[10px] uppercase tracking-[0.06em]";
/** Carte de base, sans padding (p-4 par défaut). */
const CARD = "rounded-[14px] border border-agon-brd bg-agon-s1";

export default function ProfilPage() {
  const isDesktop = useIsDesktop();
  const { profile, updateAthleteProfile } = useAuth();
  const { athleteId, athleteProfile, viewOnly } = useAthleteContext();
  const chrome = useAthleteChrome();

  const [editing, setEditing] = useState(false);
  const displayProfile = athleteProfile ?? profile;

  // Lien direct vers une section (#mes-coachs depuis le menu, #mon-staff…)
  const { hash, search } = useLocation();
  useScrollToHash(hash);
  // Retour d'autorisation COROS / Garmin : le résultat s'affiche sur la page des montres.
  if (!viewOnly && /[?&](coros|garmin)=/.test(search)) return <Navigate to={`/athlete/montres${search}`} replace />;

  return (
    <div className={cn("mx-auto", isDesktop ? "max-w-[1248px]" : "max-w-[480px]")}>
    <AthletePageHeader title="Profil" />
    {/* Ordinateur (planche AthOrdiBProfil) : profil à gauche (1/3), le reste à droite (2/3). */}
    <div className={cn("px-5 pb-10 pt-6 [scrollbar-width:none]", isDesktop && "grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-start gap-x-8")}>
      <div className={isDesktop ? "flex min-w-0 flex-col" : "contents"}>
      {/* ── Bascule vers l'espace coach (coach-athlète) ── */}
      {!viewOnly && chrome?.onSwitchMode && (
        <button
          type="button"
          onClick={chrome.onSwitchMode}
          className={cn(CARD, "mb-6 flex w-full cursor-pointer items-center gap-3.5 border-agon-accent/40 p-4 text-left font-[inherit] text-agon-tx")}
        >
          <span aria-hidden className="flex size-10 flex-none items-center justify-center rounded-full border border-agon-accent/45 text-agon-accent">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square"><path d="M4 8H18M14 4L18 8L14 12" /><path d="M20 16H6M10 12L6 16L10 20" /></svg>
          </span>
          <span className="min-w-0 flex-1">
            <span className="agon-mono block text-[10.5px] uppercase tracking-[0.12em] text-agon-accent">Mode coach</span>
            <span className="block text-[15px] font-medium">Passer à ton espace coach</span>
            <span className="block text-[12px] text-agon-tx3">Tes athlètes, leur planning et leurs retours</span>
          </span>
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" className="flex-none text-agon-tx3"><path d="M9 5L16 12L9 19" /></svg>
        </button>
      )}

      {/* ── Profil ── */}
      <div className="mb-6">
        <SectionTitle>Identité</SectionTitle>
        {editing && athleteId ? (
          <ProfileEditForm
            profile={displayProfile}
            onSave={async (fields) => {
              await updateAthleteProfile(athleteId, fields);
              setEditing(false);
              toast.success("Profil mis à jour");
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className={cn(CARD, "relative flex flex-col gap-3 overflow-hidden p-[18px]")}>
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[22px] bg-[url(/brand/agon-pattern-frise-meandre-sombre.svg)] bg-[length:auto_22px] bg-repeat-x opacity-[0.22]" />
            <div className="relative z-[1] flex items-center gap-3.5 pt-2">
              <span className="agon-display box-border flex size-[52px] flex-none items-center justify-center rounded-full border-2 border-agon-accent text-[20px] text-agon-h-sable-clair shadow-[0_0_0_4px_color-mix(in_srgb,var(--agon-accent)_14.1%,transparent)]">
                {(displayProfile?.full_name ?? "?").charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="agon-display truncate text-[16px] font-normal tracking-[0.05em] text-agon-tx">{displayProfile?.full_name ?? "—"}</div>
              </div>
              {!viewOnly && (
                <button
                  onClick={() => setEditing(true)}
                  className="h-9 cursor-pointer whitespace-nowrap rounded-[10px] border-none bg-agon-accent px-4 font-[inherit] text-[11px] font-semibold text-agon-ink"
                >
                  Modifier
                </button>
              )}
            </div>
            <div className="relative z-[1] grid grid-cols-[1fr_1fr] gap-2">
              {[
                { l: "Date de naissance", v: fmtDay(displayProfile?.birth_date, { year: true }) },
                { l: "Âge", v: ageFromBirth(displayProfile?.birth_date) != null ? `${ageFromBirth(displayProfile?.birth_date)} ans` : displayProfile?.age ? `${displayProfile.age} ans` : "—" },
                { l: "Taille", v: displayProfile?.height_cm ? `${displayProfile.height_cm} cm` : "—" },
                { l: "Genre", v: displayProfile?.gender === "male" ? "Homme" : displayProfile?.gender === "female" ? "Femme" : "—" },
              ].map(({ l, v }) => (
                <div key={l} className="flex min-w-0 flex-col gap-[3px] rounded-[10px] border border-agon-brd bg-agon-s2 px-3 py-2.5">
                  <span className={cn(KICKER, "text-agon-tx3")}>{l}</span>
                  <span className="whitespace-nowrap text-[15px] font-medium text-agon-tx">{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Blessures ── */}
      {athleteId && (
        <div className="mb-6">
          <SectionTitle>Blessures</SectionTitle>
          <MedicalEntriesSection athleteId={athleteId} canEdit quickDeclare={!viewOnly} />
        </div>
      )}

      </div>
      <div className={isDesktop ? "flex min-w-0 flex-col" : "contents"}>
      {/* ── Semaine type et matériel : lus par le coach dans son planning, il peut les compléter ── */}
      {athleteId && (
        <>
          <div id="ma-semaine" className="mb-6 scroll-mt-14">
            <SectionTitle>Ma semaine type</SectionTitle>
            <p className="-mt-1.5 mb-3 text-[13px] text-agon-tx3">Ton coach s'en sert pour placer tes séances. Pour des vacances ou un rendez-vous, ajoute plutôt un événement.</p>
            <WeekTemplatePanel athleteId={athleteId} />
          </div>
          <div id="mon-materiel" className="mb-6 scroll-mt-14">
            <SectionTitle>Mon matériel</SectionTitle>
            <p className="-mt-1.5 mb-3 text-[13px] text-agon-tx3">Ce que tu peux utiliser chez toi ou dans ta salle.</p>
            <EquipmentPanel athleteId={athleteId} />
          </div>
        </>
      )}

      {/* ── Mes coachs (double coach) ── */}
      {!viewOnly && athleteId && (
        <div id="mes-coachs" className="mb-6 scroll-mt-14">
          <SectionTitle>Mes coachs</SectionTitle>
          <div className="flex flex-col gap-3">
            <CoCoachPanel athleteId={athleteId} athleteName={displayProfile?.full_name ?? "toi"} mode="athlete" />
            <BookingSection />
            <SeenRetours athleteId={athleteId} />
            <SharedBilansLink athleteId={athleteId} />
            <CoachActions />
          </div>
        </div>
      )}

      {/* ── Mon staff (kiné, ostéo, nutritionniste…) ── */}
      {!viewOnly && athleteId && (
        <div id="mon-staff" className="mb-6">
          <SectionTitle>Mon staff</SectionTitle>
          <AthleteStaffPanel athleteId={athleteId} athleteName={displayProfile?.full_name ?? "toi"} mode="athlete" />
        </div>
      )}

      {/* ── Montres ── */}
      {!viewOnly && (
        <div className="mb-6">
          <SectionTitle>Montres</SectionTitle>
          <Link
            to="/athlete/montres"
            className={cn(CARD, "flex min-h-12 items-center justify-between px-4 text-[14px] text-agon-tx no-underline")}
          >
            Montres et données
            <span aria-hidden className="text-agon-tx3">›</span>
          </Link>
        </div>
      )}

      {/* ── Réglages : confidentialité et avis. Droits personnels, jamais dans l'aperçu du coach. ── */}
      {!viewOnly && (
        <div className="mb-6">
          <SectionTitle>Réglages</SectionTitle>
          <div className="flex flex-col gap-3">
            <NotificationsSetting audience="athlete" />
            <CarriedSportsSetting />
            <PrivacySection />
            <AppFeedbackSection />
          </div>
        </div>
      )}

      {/* ── Déconnexion ── */}
      {!viewOnly && (
        <div className="overflow-hidden rounded-[14px] border border-agon-rouge/40 bg-agon-rouge/[0.122]">
          <button
            onClick={async () => {
              if (!confirmLogout()) return;
              await logoutDevice().catch(() => {});
              window.location.href = "/login";
            }}
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 border-none bg-transparent font-[inherit] text-[14px] font-medium text-agon-rouge"
          >
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square"><path d="M12 3V11M7 6.5A7 7 0 1 0 17 6.5" /></svg>
            Déconnexion
          </button>
        </div>
      )}
      </div>
    </div>
    </div>
  );
}

// ── Profile Edit Form ─────────────────────────────────────────────────────────

interface ProfileFields {
  first_name: string;
  last_name: string;
  age: number | null;
  birth_date: string | null;
  height_cm: number | null;
  gender: "male" | "female" | null;
  weight_kg: number | null;
  body_fat_pct: number | null;
  base_metabolism: number | null;
}

function ProfileEditForm({
  profile, onSave, onCancel,
}: {
  profile: { first_name?: string | null; last_name?: string | null; birth_date?: string | null; height_cm?: number | null; gender?: "male" | "female" | null; weight_kg?: number | null; body_fat_pct?: number | null; base_metabolism?: number | null } | null;
  onSave: (f: ProfileFields) => Promise<void>;
  onCancel: () => void;
}) {
  const [firstName, setFirstName] = useState(profile?.first_name ?? "");
  const [lastName, setLastName] = useState(profile?.last_name ?? "");
  const [birthDate, setBirthDate] = useState(profile?.birth_date ?? "");
  const [heightCm, setHeightCm] = useState(profile?.height_cm?.toString() ?? "");
  const [gender, setGender] = useState<"male" | "female" | "">(profile?.gender ?? "");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const bd = birthDate || null;
      await onSave({
        first_name: firstName,
        last_name: lastName,
        birth_date: bd,
        age: ageFromBirth(bd),
        height_cm: heightCm ? Number(heightCm) : null,
        gender: gender || null,
        weight_kg: profile?.weight_kg ?? null,
        body_fat_pct: profile?.body_fat_pct ?? null,
        base_metabolism: profile?.base_metabolism ?? null,
      });
    } catch {
      toast.error("Erreur lors de la sauvegarde");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cn(CARD, "p-4")}>
      <div className="mb-3.5 text-[14px] font-bold text-agon-tx">Modifier mon profil</div>
      <div className="mb-3 grid grid-cols-[1fr_1fr] gap-3">
        <div>
          <label className={labelClass}>Prénom</label>
          <input className={inputClass} value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="Prénom" />
        </div>
        <div>
          <label className={labelClass}>Nom</label>
          <input className={inputClass} value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Nom" />
        </div>
      </div>
      <div className="mb-3 grid grid-cols-[1fr_1fr] gap-3">
        <div>
          <label className={labelClass}>Date de naissance</label>
          <input className={inputClass} type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} />
        </div>
        <div>
          <label className={labelClass}>Genre</label>
          <select
            className={cn(inputClass, "cursor-pointer")}
            value={gender}
            onChange={e => setGender(e.target.value as "male" | "female" | "")}
          >
            <option value="">Non renseigné</option>
            <option value="male">Homme</option>
            <option value="female">Femme</option>
          </select>
        </div>
      </div>
      <div className="mb-4 grid grid-cols-[1fr_1fr] gap-3">
        <div>
          <label className={labelClass}>Taille (cm)</label>
          <input className={inputClass} type="number" value={heightCm} onChange={e => setHeightCm(e.target.value)} placeholder="175" />
        </div>
      </div>
      <div className="flex justify-end gap-2.5">
        <button onClick={onCancel} className={cn(btnBase, "border border-agon-brd bg-agon-s2 text-agon-tx3")}>Annuler</button>
        <button onClick={handleSave} disabled={saving} className={cn(btnBase, "border-none bg-agon-or-vif text-agon-ink", saving && "opacity-60")}>
          {saving ? "..." : "Enregistrer"}
        </button>
      </div>
    </div>
  );
}
