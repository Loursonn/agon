import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useBilanShares } from "@/features/shared/hooks/useBilan";

/** Profil › Mes coachs : retrouver les bilans partagés, une fois lus. Rien tant qu'il n'y en a pas. */
export function SharedBilansLink({ athleteId }: { athleteId: string }) {
  const { data = [] } = useBilanShares(athleteId);
  if (data.length === 0) return null;
  return (
    <Link to="/athlete/bilan" className="flex min-h-11 items-center justify-between rounded-[14px] border border-agon-brd bg-agon-s1 px-3.5 text-[14px] text-agon-tx no-underline">
      {data.length > 1 ? `Mes ${data.length} bilans partagés` : "Mon bilan partagé"}
      <ChevronRight size={18} aria-hidden className="text-agon-tx2" />
    </Link>
  );
}
