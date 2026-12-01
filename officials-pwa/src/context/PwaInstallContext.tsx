import React, { createContext, useContext, useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface PwaInstallContextValue {
  isInstalled: boolean;
  canPromptNatively: boolean;
  triggerInstall: () => Promise<void>;
}

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    setIsInstalled(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuideModal(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  async function triggerInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowGuideModal(true);
  }

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <PwaInstallContext.Provider
      value={{
        isInstalled,
        canPromptNatively: Boolean(deferredPrompt),
        triggerInstall,
      }}
    >
      {children}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icons/icon-192.png"
                  alt="Police PWA Icon"
                  className="h-11 w-11 rounded-xl border border-slate-200"
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Install Police Officials PWA
                  </h3>
                  <p className="text-xs text-slate-500">
                    Add to Home Screen / Desktop
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isIos ? (
              <ol className="list-decimal list-inside space-y-2 text-xs text-slate-700">
                <li>
                  Tap the <Share className="inline h-3.5 w-3.5 text-navy-800" />{" "}
                  <strong>Share</strong> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> to install the Police Officials PWA app.
                </li>
              </ol>
            ) : (
              <ol className="list-decimal list-inside space-y-2 text-xs text-slate-700">
                <li>
                  Open your browser menu (<strong>&#8942;</strong> on Android Chrome or the{" "}
                  <Download className="inline h-3.5 w-3.5 text-navy-800" />{" "}
                  <strong>Install</strong> icon in the Chrome/Edge address bar).
                </li>
                <li>
                  Select <strong>Install app</strong> or{" "}
                  <strong>Install Police Officials PWA</strong>.
                </li>
              </ol>
            )}

            <button
              onClick={() => setShowGuideModal(false)}
              className="w-full rounded-xl bg-navy-800 py-2.5 text-xs font-semibold text-white"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall() {
  const ctx = useContext(PwaInstallContext);
  if (!ctx) throw new Error("usePwaInstall must be used inside PwaInstallProvider");
  return ctx;
}
