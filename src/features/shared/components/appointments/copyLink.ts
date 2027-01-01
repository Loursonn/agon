import { toast } from "sonner";

export async function copyLink(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Lien copié");
  } catch {
    toast.error("Copie impossible sur cet appareil");
  }
}
