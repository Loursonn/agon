import { Component, type ReactNode } from "react";
import { claimAutoReload, isChunkLoadError, reloadToLatest } from "@/lib/chunkReload";

interface State { error: Error | null; reloading: boolean }

/** Dernier filet de l'app. Fichier disparu après une mise en ligne : recharge une fois, puis propose un bouton. */
export class AppErrorBoundary extends Component<{ children: ReactNode; reload?: (dropCache?: boolean) => Promise<void> }, State> {
  state: State = { error: null, reloading: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (!isChunkLoadError(error)) return;
    let storage: Storage;
    try { storage = window.sessionStorage; } catch { return; }
    if (claimAutoReload(storage, Date.now(), navigator.onLine)) this.reload(false);
  }

  reload(dropCache: boolean) {
    this.setState({ reloading: true });
    void (this.props.reload ?? reloadToLatest)(dropCache);
  }

  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    const outdated = isChunkLoadError(error);
    return (
      <div className="flex min-h-screen items-center justify-center bg-agon-bg p-6 text-agon-tx">
        <div className="max-w-[480px] text-center" role="alert">
          <div className="mb-2 text-[18px] font-bold">
            {reloading ? "Mise à jour d'Agon…" : outdated ? "Agon a été mis à jour" : "Erreur au chargement"}
          </div>
          {!reloading && (
            <>
              <p className="mb-4 text-[13px] text-agon-tx2">
                {outdated
                  ? "Cette page n'a pas pu s'ouvrir. Vérifie ta connexion, puis recharge."
                  : error.message}
              </p>
              <button
                type="button"
                onClick={() => this.reload(outdated)}
                className="min-h-[44px] cursor-pointer rounded-[6px] border-none bg-agon-accent px-5 text-[14px] font-bold text-agon-ink"
              >
                Recharger
              </button>
              {!outdated && (
                <div className="mt-4 break-all rounded-[4px] bg-agon-s1 p-3 text-left font-mono text-[11px] text-agon-tx3">
                  {error.stack?.slice(0, 300)}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }
}
