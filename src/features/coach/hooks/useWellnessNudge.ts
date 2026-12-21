import { useMutation } from "@tanstack/react-query";
import { sendWellnessNudge } from "@/api/notifications";

/** Coach : relance « Ton coach attend ton wellness » envoyée à la main. */
export function useWellnessNudge() {
  return useMutation({ mutationFn: (athleteId: string) => sendWellnessNudge(athleteId) });
}
