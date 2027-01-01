import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { calendarErrorMessage, finishGoogleCalendar, invalidateCalendar } from "@/api/calendar";

/** Retour de Google : échange le code contre un accès, puis ramène aux réglages. */
export default function GoogleCalendarReturn() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const started = useRef(false);
  useEffect(() => {
    // Le code ne vaut qu'une fois : jamais deux envois.
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    void (async () => {
      if (!code || !state) toast.info("Google Agenda n'est pas connecté.");
      else {
        try {
          await finishGoogleCalendar(code, state);
          toast.success("Google Agenda connecté : choisis ton agenda");
        } catch (e) {
          toast.error(calendarErrorMessage(e));
        }
      }
      await invalidateCalendar(qc);
      navigate("/coach/settings?section=rendezvous", { replace: true });
    })();
  }, [navigate, qc]);
  return <p role="status" className="m-0 flex min-h-screen items-center justify-center bg-agon-bg text-[14px] text-agon-tx2">Connexion à Google Agenda…</p>;
}
