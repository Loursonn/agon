import { useState } from "react";
import type { VideoMode } from "@/api/appointments";
import { useAuth } from "@/hooks/useAuth";
import { useCalendarStatus } from "@/features/shared/hooks/useCalendar";
import { normalizeVideoUrl } from "@/lib/appointments";

export interface VideoChoice {
  mode: VideoMode;
  setMode: (m: VideoMode) => void;
  url: string;
  setUrl: (u: string) => void;
  /** Lien saisi mais pas valide. */
  badUrl: boolean;
  /** Adresse à enregistrer en mode « lien ». */
  videoUrl: string | null;
  canMeet: boolean;
}

/** Visio ou téléphone : ce qui existe déjà, sinon les réglages du coach. */
export function useVideoChoice(
  existing: { video_mode: VideoMode; video_url: string | null } | undefined, defaults: { video_mode: VideoMode; video_url: string | null },
): VideoChoice {
  const { user } = useAuth();
  const { data: calendar } = useCalendarStatus(user?.id);
  const [typedMode, setMode] = useState<VideoMode | null>(existing?.video_mode ?? null);
  const [typedUrl, setUrl] = useState<string | null>(existing ? existing.video_url ?? "" : null);
  // Un lien Meet ne se crée qu'avec un agenda Google relié ; un rendez-vous qui en a un le garde.
  const canMeet = !!calendar?.calendar_id || existing?.video_mode === "meet";
  const wanted = typedMode ?? defaults.video_mode;
  const mode: VideoMode = wanted === "meet" && !canMeet ? "lien" : wanted;
  const url = typedUrl ?? defaults.video_url ?? "";
  const videoUrl = normalizeVideoUrl(url);
  return { mode, setMode, url, setUrl, videoUrl, canMeet, badUrl: mode === "lien" && url.trim() !== "" && !videoUrl };
}
